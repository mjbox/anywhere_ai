import { DatabaseSync } from "node:sqlite";
import {
  existsSync,
  readFileSync,
  mkdirSync,
  statSync,
  realpathSync,
} from "node:fs";
import { homedir, hostname } from "node:os";
import { join } from "node:path";
import { fork, execFileSync } from "node:child_process";
import { randomUUID as uuid, randomBytes } from "node:crypto";
import pty from "@lydell/node-pty";
import headless from "@xterm/headless";
import addon from "@xterm/addon-serialize";
import { restorePlan } from "./restore.js";

process.umask(0o077);
const folder = process.env.ANY_DIR || join(import.meta.dirname, "../.state");
mkdirSync(folder, { recursive: true, mode: 0o700 });
const root = realpathSync(folder);
if (statSync(root).mode & 0o077) throw Error("Private directory required");
const db = new DatabaseSync(join(root, "workspace.db"));
db.exec(
  "PRAGMA locking_mode=EXCLUSIVE; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS catalog(id INTEGER PRIMARY KEY, body TEXT); BEGIN EXCLUSIVE; COMMIT",
);
const save = db.prepare("INSERT OR REPLACE INTO catalog VALUES (1,?)");
let state = JSON.parse(
  db.prepare("SELECT body FROM catalog WHERE id=1").get()?.body || "null",
) || {
  rev: 0,
  groups: [{ id: "home", name: "기본 그룹" }],
  items: [],
  ops: [],
};
const host = hostname() + "/" + process.getuid();
let boot;
try {
  boot = execFileSync("/usr/sbin/sysctl", ["-n", "kern.bootsessionuuid"], {
    encoding: "utf8",
  }).trim();
} catch {
  console.warn("부팅 확인 불가");
}
const originFile = join(root, "https-origin");
const origin =
  process.env.ANY_ORIGIN ||
  (existsSync(originFile)
    ? readFileSync(originFile, "utf8").trim()
    : undefined);
if (
  origin &&
  (new URL(origin).origin !== origin || !origin.startsWith("https://"))
)
  throw Error("ANY_ORIGIN requires an HTTPS origin");
const loginMode = process.argv.includes("--login-service");
function servicePassword() {
  const path = join(root, "login-password");
  const info = statSync(path);
  if (info.mode & 0o077 || info.uid !== process.getuid())
    throw Error("Private service password file required");
  return readFileSync(path, "utf8").trim();
}
const stored = existsSync(join(root, "login-password"));
const password =
  loginMode || stored
    ? servicePassword()
    : process.env.ANY_PASSWORD || randomBytes(18).toString("base64url");
if (!stored && !loginMode && !process.env.ANY_PASSWORD)
  console.log("임시 로그인 암호", password);
if (Array.from(password).length < 4 || Buffer.byteLength(password) > 512)
  throw Error("Use at least 4 characters");
const env = Object.fromEntries(
  ["HOME", "PATH", "USER", "SHELL", "TMPDIR", "LOGNAME"]
    .map((k) => [k, process.env[k]])
    .filter(([, v]) => v),
);
Object.assign(env, {
  LANG: "en_US.UTF-8",
  LC_ALL: "en_US.UTF-8",
  TERM: "xterm-256color",
});
const tm = ["-f", "/dev/null", "-S", join(root, "mux")];
const mux = (...args) =>
  execFileSync("tmux", [...tm, ...args], {
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 2500,
  }).trim();
const clients = new Map(),
  runs = new Map();
let web;
function send(id, data) {
  if (web?.connected && clients.has(id))
    web.send({ id, data }, (err) => {
      if (err && !["EPIPE", "ERR_IPC_CHANNEL_CLOSED"].includes(err.code))
        throw err;
    });
}
function list(id) {
  send(id, {
    type: "list",
    rev: state.rev,
    items: state.items.map((t) => ({ ...t, live: runs.has(t.id) })),
    groups: state.groups,
    ops: state.ops,
  });
}
function commit() {
  state.rev++;
  save.run(JSON.stringify(state));
  for (const id of clients.keys()) list(id);
}
function broadcast(r, data) {
  for (const [id, c] of clients)
    if (c.run === r) send(id, { ...data, run: r.t.run });
}
function control(r, id) {
  r.owner = id;
  r.epoch++;
  for (const [k, c] of clients)
    if (c.run === r)
      send(k, { type: "role", run: r.t.run, owner: k === id, epoch: r.epoch });
}
function detach(id) {
  const c = clients.get(id),
    r = c?.run;
  if (!r) return;
  c.run = null;
  if (r.owner === id) control(r, null);
}
function snapshot(id, r) {
  send(id, {
    type: "screen",
    run: r.t.run,
    cols: r.term.cols,
    rows: r.term.rows,
    seq: r.seq,
    screen: r.serializer.serialize({ scrollback: 0 }),
    owner: r.owner === id,
    epoch: r.epoch,
  });
}
function start(t, reconnect = false) {
  const cwd = t.cwd;
  if (!reconnect && !statSync(cwd).isDirectory()) throw Error("폴더 확인 필요");
  const target = "a" + t.run;
  let file = env.SHELL || "/bin/zsh",
    args = ["-l"];
  if (t.persist) {
    if (!reconnect)
      mux(
        "new-session",
        "-d",
        "-s",
        target,
        "-c",
        cwd,
        "-x",
        "110",
        "-y",
        "32",
      );
    mux("has-session", "-t", "=" + target);
    file = "tmux";
    args = [...tm, "attach-session", "-t", "=" + target];
  }
  const child = pty.spawn(file, args, {
    cwd: reconnect ? homedir() : cwd,
    cols: 110,
    rows: 32,
    name: "xterm-256color",
    env,
  });
  const term = new headless.Terminal({
    cols: 110,
    rows: 32,
    scrollback: 10000,
    allowProposedApi: true,
  });
  const serializer = new addon.SerializeAddon();
  term.loadAddon(serializer);
  const r = {
    child,
    term,
    serializer,
    t,
    epoch: 0,
    seq: 0,
    requests: new Set(),
  };
  runs.set(t.id, r);
  t.status = t.restored ? "재부팅 후 새 실행" : "실행 중";
  let queued = 0;
  child.onData((data) => {
    queued += data.length;
    if (queued > 262144) child.pause();
    term.write(data, () => {
      broadcast(r, { type: "out", seq: ++r.seq, data });
      queued -= data.length;
      if (queued < 65536) child.resume();
    });
  });
  child.onExit(() => {
    if (runs.get(t.id) !== r) return;
    runs.delete(t.id);
    broadcast(r, { type: "end" });
    t.status = "종료됨";
    t.active = false;
    commit();
  });
}
function resumePersistent(t) {
  const target = "=a" + t.run;
  try {
    mux("has-session", "-t", target);
  } catch (error) {
    if (!t.pending) throw error;
    // A pending reservation can only create its own unique tmux name.
    start(t);
    t.pending = false;
    return;
  }
  start(t, true);
  t.pending = false;
}
for (const t of state.items) {
  const plan = restorePlan(t, host, boot);
  if (plan === "skip") continue;
  if (plan === "wait") {
    if (
      !t.persist ||
      (boot && t.boot && boot !== t.boot && host === t.host && !t.auto)
    ) {
      t.active = false;
      t.status = "실행 소실";
    } else t.status = "확인 필요";
    continue;
  }
  try {
    if (plan === "new") {
      t.run = uuid();
      t.boot = boot;
      t.restored = true;
      t.pending = true;
      commit();
    }
    resumePersistent(t);
  } catch {
    t.status = "복원 대기";
  }
}
commit();
setInterval(() => {
  let dirty = false;
  for (const { t } of runs.values())
    if (t.persist) {
      try {
        const cwd = mux(
          "display-message",
          "-p",
          "-t",
          "a" + t.run,
          "#{pane_current_path}",
        );
        if (cwd.startsWith("/") && cwd !== t.cwd) {
          t.cwd = cwd;
          dirty = true;
        }
      } catch {}
    }
  if (dirty) save.run(JSON.stringify(state));
}, 5000).unref();
const label = (s) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= 64;
function change(id, d) {
  if (typeof d.op !== "string" || d.op.length > 64) return;
  if (state.ops.includes(d.op)) return list(id);
  if (d.rev !== state.rev) {
    list(id);
    return send(id, { type: "conflict" });
  }
  const item = state.items.find((t) => t.id === d.item);
  const group = state.groups.find((g) => g.id === d.group);
  const name = label(d.name) ? d.name.trim() : null;
  if (d.type === "group" && name && group)
    state.groups.push({
      id: uuid(),
      name,
      parent: group.id === "home" ? null : group.id,
    });
  else if (d.type === "fold" && group) group.fold = !group.fold;
  else if (d.type === "rename" && name && (item || group))
    (item || group).name = name;
  else if (d.type === "ungroup" && group && group.id !== "home") {
    state.groups = state.groups.filter((g) => g !== group);
    for (const t of state.items) if (t.group === group.id) t.group = "home";
    for (const g of state.groups) if (g.parent === group.id) g.parent = null;
  } else if (d.type === "move" && item && group) {
    item.group = group.id;
    state.items = state.items.filter((t) => t !== item);
    const pos = state.items.findIndex(
      (t) => t.id === d.before && t.group === group.id,
    );
    state.items.splice(pos < 0 ? state.items.length : pos, 0, item);
  } else if (d.type === "create" && name && group && runs.size < 16) {
    const t = {
      id: uuid(),
      run: uuid(),
      host,
      boot,
      cwd: d.cwd ? realpathSync(d.cwd) : homedir(),
      active: true,
      persist: d.persist === true,
      auto: d.auto !== false,
      name,
      group: group.id,
    };
    start(t);
    state.items.push(t);
    group.fold = false;
    send(id, { type: "created", item: t.id });
  } else if (
    d.type === "stop" &&
    item &&
    runs.get(item.id)?.owner === id &&
    item.run === d.run &&
    d.epoch === runs.get(item.id).epoch
  ) {
    item.active = false;
    commit();
    if (item.persist) mux("kill-session", "-t", "=a" + item.run);
    else runs.get(item.id).child.kill();
  } else if (
    d.type === "retry" &&
    item &&
    !runs.has(item.id) &&
    item.run === d.run &&
    ["attach", "pending"].includes(restorePlan(item, host, boot))
  ) {
    resumePersistent(item);
  } else if (
    d.type === "restart" &&
    item &&
    !item.active &&
    !runs.has(item.id) &&
    item.run === d.run
  ) {
    const next = {
      ...item,
      run: uuid(),
      boot,
      host,
      active: true,
      pending: false,
      restored: false,
    };
    start(next);
    state.items[state.items.indexOf(item)] = next;
  } else if (d.type === "remove" && item && !runs.has(item.id) && !item.active)
    state.items = state.items.filter((t) => t !== item);
  else throw Error("잘못된 요청");
  state.ops.push(d.op);
  state.ops = state.ops.slice(-128);
  commit();
}
function handle({ id, data: d }) {
  if (!d) {
    detach(id);
    clients.delete(id);
    return;
  }
  if (!clients.has(id)) clients.set(id, {});
  const c = clients.get(id);
  if (d.type === "list") return list(id);
  if (d.type === "watch") {
    detach(id);
    const r = runs.get(d.item);
    if (!r || d.run !== r.t.run) return;
    c.run = r;
    if (!r.owner) {
      r.owner = id;
      r.epoch++;
    }
    return snapshot(id, r);
  }
  if (d.op) return change(id, d);
  const r = c.run;
  if (!r || d.run !== r.t.run || runs.get(r.t.id) !== r) return;
  if (d.type === "take" && d.epoch === r.epoch) return control(r, id);
  if (d.type === "history") {
    if (r.t.persist) {
      const lines = mux(
        "capture-pane",
        "-p",
        "-S",
        "-10000",
        "-t",
        "a" + r.t.run,
      ).split("\n");
      const end = Math.min(
        lines.length,
        Number.isInteger(d.end) ? d.end : lines.length,
      );
      const from = Math.max(0, end - 200);
      return send(id, {
        type: "history",
        run: r.t.run,
        from,
        lines: lines.slice(from, end),
      });
    }
    const b = r.term.buffer.normal;
    const end = Math.min(b.length, Number.isInteger(d.end) ? d.end : b.length);
    const from = Math.max(0, end - 200);
    const lines = [];
    for (let i = from; i < end; i++)
      lines.push(b.getLine(i).translateToString(true));
    return send(id, { type: "history", run: r.t.run, from, lines });
  }
  if (r.owner !== id || r.epoch !== d.epoch) return;
  if (d.type === "input" && typeof d.text === "string") {
    if (d.request && r.requests.has(d.request))
      return send(id, { type: "ack", request: d.request, run: d.run });
    r.child.write(d.text + (d.submit ? String.fromCharCode(13) : ""));
    if (d.request) {
      r.requests.add(d.request);
      if (r.requests.size > 256)
        r.requests.delete(r.requests.values().next().value);
    }
    if (d.request) send(id, { type: "ack", request: d.request, run: d.run });
  }
  if (
    d.type === "size" &&
    Number.isInteger(d.cols) &&
    Number.isInteger(d.rows) &&
    d.cols >= 20 &&
    d.rows >= 5 &&
    d.cols <= 350 &&
    d.rows <= 140 &&
    (d.cols !== r.term.cols || d.rows !== r.term.rows)
  ) {
    r.term.resize(d.cols, d.rows);
    r.child.resize(d.cols, d.rows);
    broadcast(r, { type: "size", cols: d.cols, rows: d.rows });
  }
}
function launch() {
  web = fork(new URL("./web.js", import.meta.url), [], {
    env: {
      ANY_ORIGIN: origin,
      ANY_PASSWORD: existsSync(join(root, "login-password"))
        ? servicePassword()
        : password,
      ANY_DIR: root,
      ANY_PORT: process.env.ANY_PORT || "7327",
    },
  });
  web.on("error", (e) => console.error("web", e.code));
  web.on("message", (m) => {
    try {
      handle(m);
    } catch (e) {
      if (e.code === "ERR_SQLITE_ERROR") throw e;
      send(m.id, {
        type: "error",
        message: "요청 실패 · 폴더와 실행 상태를 확인하세요",
      });
    }
  });
  web.on("exit", (code) => {
    if (code) console.error("웹 서버 종료", code);
    for (const id of clients.keys()) detach(id);
    clients.clear();
  });
}
launch();
process.on("SIGUSR2", () => {
  if (web.connected) {
    web.once("exit", launch);
    web.kill();
  } else launch();
});
