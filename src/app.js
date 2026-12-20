const $ = (s) => document.querySelector(s),
  main = $("main"),
  login = $("#login"),
  view = $("#view"),
  draft = $("textarea"),
  create = $("#create"),
  log = $("#log");
let ws,
  state,
  selected = sessionStorage.selected,
  run,
  term,
  owner = false,
  epoch,
  seq,
  ready = false,
  timer,
  older,
  op,
  recover = true;
const prefix = "any27-edit-";
function restoreEdits() {
  const key = Object.keys(localStorage).find(
    (k) => k.startsWith(prefix) && k !== prefix + op,
  );
  const box = $("#retry");
  box.hidden = true;
  if (!key) return;
  if (state.ops.includes(key.slice(prefix.length))) {
    localStorage.removeItem(key);
    return restoreEdits();
  }
  const { type, data } = JSON.parse(localStorage.getItem(key));
  const target = state.groups.find((g) => g.id === data.group);
  const name =
    state.items.find((t) => t.id === data.item)?.name ||
    target?.name ||
    "삭제된 항목";
  box.querySelector("p").textContent =
    "미확인 편집 · " +
    name +
    " → " +
    (data.name || target?.name || "목적지 없음");
  box.hidden = false;
  $("#apply").disabled =
    !!(data.group && !target) ||
    !!(data.item && !state.items.some((t) => t.id === data.item));
  $("#discard").onclick = () => {
    localStorage.removeItem(key);
    restoreEdits();
  };
  $("#apply").onclick = () => {
    if (op) return;
    edit(type, data);
    localStorage.removeItem(key);
    restoreEdits();
  };
}
const status = (s) => ($("#status").textContent = s);
const post = (path, body) => fetch("/" + path, { method: "POST", body });
async function connect() {
  clearTimeout(timer);
  try {
    if (!(await post("check")).ok) {
      $("#passwordDialog").close();
      main.hidden = true;
      login.hidden = false;
      return;
    }
    login.hidden = true;
    main.hidden = false;
    recover = true;
    ws = new WebSocket(location.origin.replace(/^http/, "ws") + "/ws");
    ws.onmessage = (e) => receive(JSON.parse(e.data));
    ws.onclose = () => {
      term?.dispose();
      term = null;
      ready = false;
      role();
      status("연결 복구 중");
      timer = setTimeout(connect, 900);
    };
  } catch {
    timer = setTimeout(connect, 1500);
  }
}
login.onsubmit = async (e) => {
  e.preventDefault();
  const res = await post("login", login.querySelector("input").value);
  if (!res.ok)
    return (login.querySelector("p").textContent =
      res.status === 429 ? "잠시 후 다시 시도하세요" : "암호를 확인하세요");
  login.reset();
  connect();
};
$("#logout").onclick = async () => {
  await post("logout");
  sessionStorage.clear();
  for (const k of Object.keys(localStorage))
    if (k.startsWith(prefix)) localStorage.removeItem(k);
  location.reload();
};
function send(type, data = {}) {
  if (ws?.readyState !== 1) return false;
  ws.send(JSON.stringify({ type, run, epoch, ...data }));
  return true;
}
function edit(type, data) {
  if (op) return status("저장 결과 확인 중");
  op = crypto.randomUUID();
  if (["move", "group", "rename"].includes(type))
    localStorage.setItem(prefix + op, JSON.stringify({ type, data }));
  status("저장 중");
  if (!send(type, { ...data, op, rev: state.rev })) status("저장 확인 필요");
}
function button(label, fn, cls = "") {
  const b = document.createElement("button");
  b.className = cls;
  b.textContent = label;
  b.onclick = fn;
  return b;
}
function options(select, chosen) {
  select.replaceChildren(
    ...state.groups.map(
      (g) => new Option(g.name, g.id, false, g.id === chosen),
    ),
  );
}
const item = () => state?.items.find((t) => t.id === selected);
function draw() {
  const nav = $("nav");
  nav.replaceChildren();
  function row(depth, cls, ...els) {
    const el = document.createElement("div");
    el.className = "row " + cls;
    el.style.paddingLeft = Math.min(40, depth * 10) + "px";
    el.append(...els);
    nav.append(el);
  }
  function group(g, depth) {
    const actions = [
      button(
        (g.fold ? "▸ " : "▾ ") + g.name,
        () => edit("fold", { group: g.id }),
        "grow",
      ),
    ];
    if (g.id !== "home")
      actions.push(
        button("+", () => newGroup(g.id)),
        button("✎", () => rename(g)),
        button(
          "×",
          () =>
            confirm("그룹을 지우고 작업을 기본 그룹으로 옮길까요?") &&
            edit("ungroup", { group: g.id }),
        ),
      );
    row(depth, "heading", ...actions);
    if (g.fold) return;
    const items = state.items.filter((t) => t.group === g.id);
    items.forEach((t, i) => {
      const select = document.createElement("select");
      select.title = "그룹 이동";
      options(select, g.id);
      select.onchange = () => edit("move", { item: t.id, group: select.value });
      const title = button(
        (t.live ? "● " : "○ ") + t.name,
        () => choose(t.id),
        "grow",
      );
      title.title = t.cwd + " · " + t.status;
      row(
        depth,
        t.id === selected ? "active" : "",
        title,
        button("✎", () => rename(null, t)),
        ...(i
          ? [
              button("↑", () =>
                edit("move", {
                  item: t.id,
                  group: g.id,
                  before: items[i - 1].id,
                }),
              ),
            ]
          : []),
        select,
      );
    });
    state.groups
      .filter((child) => child.parent === g.id)
      .forEach((child) => group(child, depth + 1));
  }
  state.groups.filter((g) => !g.parent).forEach((g) => group(g, 0));
  $("#title").textContent = item()?.name || "작업공간";
  $("#stop").textContent = item()?.live ? "종료" : "제거";
  syncActions();
}
function rename(g, t) {
  const name = prompt("이름 변경", (g || t).name);
  if (name) edit("rename", { name, item: t?.id, group: g?.id });
}
function newGroup(group) {
  const name = prompt("그룹 이름");
  if (name) edit("group", { name, group });
}
$("#group").onclick = () => newGroup("home");
$("#new").onclick = () => {
  create.querySelector("form").reset();
  options(create.querySelector("select"), item()?.group || "home");
  create.showModal();
};
$("#cancel").onclick = () => create.close();
create.querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  edit("create", {
    name: f.get("title"),
    cwd: f.get("cwd"),
    group: f.get("group"),
    persist: f.has("persist"),
    auto: f.has("auto"),
  });
  create.close();
};
function syncActions() {
  const t = item();
  $("#restart").hidden = !t || t.live || (t.active && t.status !== "복원 대기");
  $("#restart").textContent = t?.active ? "복원 재시도" : "새 셸 열기";
  $("#stop").disabled = !t || (t.live ? !owner || !ready : t.active);
}
$("#restart").onclick = () => {
  if (item()?.active) return edit("retry", { item: selected, run });
  if (confirm("같은 폴더에 새 셸을 열까요?"))
    edit("restart", { item: selected, run });
};
$("#stop").onclick = () => {
  const t = item();
  if (t && confirm(t.name + " · " + $("#stop").textContent + "할까요?"))
    edit(t.live ? "stop" : "remove", { item: t.id, run: t.run });
};
$("#menu").onclick = () => main.classList.toggle("open");
$("section").onpointerdown = (e) => {
  if (e.target !== $("#menu")) main.classList.remove("open");
};
function choose(id) {
  main.classList.remove("open");
  sessionStorage.selected = selected = id || "";
  ready = false;
  owner = false;
  term?.dispose();
  term = null;
  log.close();
  draw();
  const t = item();
  run = t?.run;
  draft.value = sessionStorage.getItem("draft" + run) || "";
  view.textContent = t
    ? t.live
      ? "현재 화면을 불러오는 중"
      : t.status
    : "새 터미널을 만들어 주세요";
  draft.disabled = !t?.live;
  role();
  send("watch", { item: id });
}
function role() {
  syncActions();
  $("#role").textContent = ready ? (owner ? item()?.status : "보기 전용") : "";
  $("#take").hidden = !ready || owner;
  $("#history").disabled = !ready;
  for (const el of document.querySelectorAll("footer button"))
    el.disabled = !ready || !owner;
  if (term) term.options.disableStdin = !owner || !ready;
}
function fit() {
  if (!ready || !owner || !term) return;
  const box = view.querySelector(".xterm-screen")?.getBoundingClientRect();
  if (!box?.width || !box.height) return;
  const cols = Math.max(
    20,
    Math.min(
      350,
      Math.floor(((view.clientWidth - 18) * term.cols) / box.width),
    ),
  );
  const rows = Math.max(
    5,
    Math.min(
      140,
      Math.floor(((view.clientHeight - 2) * term.rows) / box.height),
    ),
  );
  if (cols !== term.cols || rows !== term.rows) send("size", { cols, rows });
}
let resize;
new ResizeObserver(() => {
  clearTimeout(resize);
  resize = setTimeout(fit, 140);
}).observe(view);
function input(text) {
  return ready && owner && send("input", { text });
}
function receive(m) {
  if (m.type === "created") {
    selected = sessionStorage.selected = m.item;
    return;
  }
  if (m.type === "list") {
    if (state && m.rev < state.rev) return;
    state = m;
    if (op && state.ops.includes(op)) {
      localStorage.removeItem(prefix + op);
      op = null;
      status("저장됨");
    } else if (op && recover) {
      status("저장 확인 필요 · 최신 목록 확인");
      op = null;
    } else if (
      !op &&
      (!$("#status").textContent || $("#status").textContent === "연결 복구 중")
    )
      status("호스트 연결됨");
    recover = false;
    restoreEdits();
    if (
      !item() ||
      item().run !== run ||
      (!term && item().live) ||
      (!item().live && term)
    )
      choose(item()?.id || state.items[0]?.id);
    else draw();
    return;
  }
  if (["error", "conflict"].includes(m.type)) {
    op = null;
    restoreEdits();
    status(m.message || "다른 PC에서 변경됨 · 다시 선택하세요");
    draw();
    return;
  }
  if (m.run !== run) return;
  if (m.type === "ack" && pending?.request === m.request) {
    if (draft.value === pending.text) {
      draft.value = "";
      draft.oninput();
    }
    pending = null;
    status("입력 전달됨");
  }
  if (m.type === "screen") {
    term?.dispose();
    ready = false;
    owner = m.owner;
    epoch = m.epoch;
    seq = m.seq;
    const t = (term = new Terminal({
      cols: m.cols,
      rows: m.rows,
      fontSize: 14,
      fontFamily: "Menlo,monospace",
      scrollback: 10000,
      theme: {
        background: "#0b1016",
        foreground: "#d7e0ec",
        cursor: "#69e4c6",
      },
      disableStdin: true,
    }));
    const div = document.createElement("div");
    div.style.visibility = "hidden";
    view.replaceChildren(div);
    t.open(div);
    t.onData((data) => {
      if (t === term) input(data);
    });
    t.write(m.screen, () => {
      if (term !== t) return;
      div.style.visibility = "visible";
      setTimeout(
        () => {
          if (t !== term) return;
          ready = true;
          role();
          if (owner) {
            fit();
            t.focus();
          }
        },
        item()?.persist ? 400 : 0,
      );
    });
  } else if (m.type === "out" && term) {
    if (m.seq !== ++seq) return choose(selected);
    term.write(m.data);
  } else if (m.type === "size" && term) term.resize(m.cols, m.rows);
  else if (m.type === "role") {
    owner = m.owner;
    epoch = m.epoch;
    role();
    fit();
  } else if (m.type === "history") {
    const pre = $("pre");
    const h = pre.scrollHeight;
    pre.textContent = m.lines.join("\n") + "\n" + pre.textContent;
    older = m.from;
    $("#older").disabled = !older;
    if (!log.open) log.showModal();
    pre.scrollTop = pre.scrollHeight - h;
  } else if (m.type === "end") {
    ready = false;
    role();
  }
}
$("#take").onclick = () => send("take");
$("#history").onclick = () => {
  $("pre").textContent = "";
  send("history");
};
$("#older").onclick = () => send("history", { end: older });
$("#close").onclick = () => log.close();
view.addEventListener(
  "wheel",
  (e) => {
    if (
      e.deltaY < 0 &&
      ready &&
      term.buffer.active.type === "normal" &&
      !term.buffer.active.viewportY &&
      !log.open
    ) {
      e.preventDefault();
      $("#history").click();
    }
  },
  { passive: false },
);
draft.oninput = () => sessionStorage.setItem("draft" + run, draft.value);
for (const [key, value] of Object.entries({
  esc: "\x1b",
  tab: "\t",
  interrupt: "\x03",
}))
  $("#" + key).onclick = () => input(value);
let pending;
function transmit(submit) {
  if (!ready || !owner || !draft.value || pending) return;
  if (draft.value.length > 9000) return status("9,000자 이하로 나눠 주세요");
  const request = crypto.randomUUID();
  pending = { text: draft.value, request, submit };
  send("input", pending);
  setTimeout(() => {
    if (pending?.request === request) {
      status("전달 여부 미확인");
      pending = null;
    }
  }, 3000);
}
$("#insert").onclick = () => transmit(false);
$("#submit").onclick = () => transmit(true);
window.onfocus = () => send("list");
connect();

const passwordDialog = $("#passwordDialog"),
  passwordForm = $("#passwordForm");
const settingsMenu = $("#settingsMenu");
for (const id of ["#loginSettings", "#headerSettings", "#sideSettings"]) {
  $(id).onclick = () => {
    settingsMenu.hidden = false;
    passwordForm.hidden = true;
    passwordDialog.setAttribute("aria-labelledby", "settingsTitle");
    passwordDialog.showModal();
  };
}
$("#closeSettings").onclick = () => passwordDialog.close();
$("#changePassword").onclick = () => {
  settingsMenu.hidden = true;
  passwordForm.hidden = false;
  passwordDialog.setAttribute("aria-labelledby", "passwordTitle");
  passwordForm.elements.current.value = login.hidden
    ? ""
    : login.querySelector("input").value;
  passwordForm.elements.current.focus();
};
$("#cancelPassword").onclick = () => passwordDialog.close();
passwordDialog.onclose = () => {
  passwordForm.reset();
  passwordForm.querySelector("p[role]").textContent = "";
};
passwordForm.onsubmit = async (event) => {
  event.preventDefault();
  const { current, next, confirm } = Object.fromEntries(
    new FormData(passwordForm),
  );
  const message = passwordForm.querySelector("p[role]");
  if (next !== confirm) {
    message.textContent = "새 비밀번호가 일치하지 않습니다.";
    return;
  }
  if (
    current === next ||
    Array.from(next).length < 4 ||
    !next.trim() ||
    new TextEncoder().encode(next).length > 512
  ) {
    message.textContent =
      "기존과 다른 비밀번호를 4자 이상 512바이트 이내로 입력하세요.";
    return;
  }
  const button = passwordForm.querySelector(".accent");
  button.disabled = true;
  try {
    const fromLogin = !login.hidden;
    if (fromLogin) {
      const auth = await post("login", current);
      if (!auth.ok) {
        message.textContent =
          auth.status === 429
            ? "잠시 후 다시 시도하세요."
            : "현재 비밀번호를 확인하세요.";
        return;
      }
    }
    const res = await post("password", JSON.stringify({ current, next }));
    if (!res.ok) {
      if (fromLogin) await post("logout");
      message.textContent =
        {
          400: "기존과 다른 비밀번호를 4자 이상 입력하세요.",
          401: "다시 로그인하세요.",
          403: "현재 비밀번호를 확인하세요.",
          429: "잠시 후 다시 시도하세요.",
        }[res.status] || "비밀번호를 저장하지 못했습니다.";
      return;
    }
    passwordDialog.close();
    if (fromLogin) {
      login.reset();
      login.querySelector("p").textContent = "";
      await connect();
    }
    status("비밀번호 변경 완료");
  } catch {
    message.textContent = "연결을 확인하고 다시 로그인하세요.";
  } finally {
    button.disabled = false;
  }
};
