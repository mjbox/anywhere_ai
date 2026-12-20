import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import {
  mkdtempSync,
  rmSync,
  copyFileSync,
  mkdirSync,
  readFileSync,
  existsSync,
  statSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium, webkit } from "playwright";
import { restorePlan } from "../src/restore.js";
import { DatabaseSync } from "node:sqlite";
import { once } from "node:events";
test("boot identity", () => {
  const t = { active: true, persist: true, auto: true, boot: "x", host: "a" };
  assert.equal(restorePlan(t, "a", "x"), "attach");
  assert.equal(restorePlan(t, "a", "y"), "new");
  assert.equal(restorePlan(t, "a", null), "wait");
  assert.equal(restorePlan({ ...t, active: false }, "a", "y"), "skip");
});
test("login service configuration in isolated home", () => {
  const root = mkdtempSync("/tmp/any27-login-");
  try {
    mkdirSync(root + "/src");
    copyFileSync("src/login-service.js", root + "/src/login-service.mjs");
    const run = (action) =>
      execFileSync(
        process.execPath,
        [root + "/src/login-service.mjs", action],
        { env: { HOME: root } },
      );
    run("enable");
    const file = root + "/Library/LaunchAgents/local.anywhere-ai.2027.plist";
    execFileSync("/usr/bin/plutil", ["-lint", file]);
    const key = root + "/.state/login-password";
    assert.equal(statSync(key).mode & 0o077, 0);
    assert.ok(
      !readFileSync(file, "utf8").includes(readFileSync(key, "utf8").trim()),
    );
    run("disable");
    assert.ok(!existsSync(file));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test("two real browsers and PTYs", { timeout: 90000 }, async () => {
  const dir = mkdtempSync("/tmp/any27-"),
    bootstrap = randomUUID(),
    port = String(30000 + Math.floor(Math.random() * 20000));
  let pass = bootstrap;
  const env = {
    ...process.env,
    ANY_ORIGIN: "",
    ANY_DIR: dir,
    ANY_PASSWORD: pass,
    ANY_PORT: port,
    SHELL: "/bin/bash",
    HOME: dir,
  };
  const url = "http://127.0.0.1:" + port;
  let proc, browser;
  function launch() {
    proc = spawn(process.execPath, ["src/start.js"], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    proc.stderr.on("data", (d) => {
      errors.push(d.toString());
      console.error(d.toString());
    });
    return once(proc.stdout, "data");
  }
  async function stop() {
    proc.kill();
    await once(proc, "exit");
  }
  const errors = [];
  async function open(width) {
    const p = await browser.newPage({ viewport: { width, height: 720 } });
    p.setDefaultTimeout(4500);
    p.on("pageerror", (e) => {
      console.error(e);
      errors.push(e);
    });
    await p.goto(url);
    await p.fill("#login input", pass);
    await p.click("#login button");
    await p.waitForSelector("#new");
    return p;
  }
  async function create(p, title) {
    await p.click("#new");
    await p.fill("[name=title]", title);
    if (title === "Persist") await p.check("[name=persist]");
    await p.click("#create .accent");
    await p.waitForFunction(
      (title) =>
        document.querySelector("#title").textContent === title &&
        !document.querySelector("#submit").disabled,
      title,
    );
    await p.waitForSelector(".xterm-screen:visible");
  }
  const type = async (p, s) => {
    await p.fill("footer textarea", s);
    await p.click("#submit");
  };
  const screen = (p) => p.locator(".xterm-rows").innerText();
  const wait = (p, s) =>
    p.waitForFunction(
      (s) => document.querySelector(".xterm-rows")?.innerText.includes(s),
      s,
    );
  try {
    await launch();
    browser = await (
      process.env.ANY_BROWSER === "webkit" ? webkit : chromium
    ).launch();
    assert.equal(
      (
        await fetch(url + "/check", {
          method: "POST",
          headers: { Origin: url },
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await fetch(url + "/login", {
          method: "POST",
          body: pass,
          headers: { Origin: "http://example.invalid" },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(url + "/login", {
          method: "POST",
          body: "wrong",
          headers: { Origin: url },
        })
      ).status,
      401,
    );
    const a = await open(1280);
    await create(a, "Normal");
    await type(a, "echo 한글테스트; echo ANCHOR=$$; seq 7000; echo READY=$$");
    await wait(a, "6999");
    const pid = (await screen(a)).match(/READY=(\d+)/)[1];
    const previous = await open(940);
    await a.click("#sideSettings");
    await a.click("#changePassword");
    assert.equal(
      await a.evaluate(
        async (current) =>
          (
            await fetch("/password", {
              method: "POST",
              body: JSON.stringify({ current, next: "123" }),
            })
          ).status,
        bootstrap,
      ),
      400,
    );
    await a.fill("#passwordForm [name=next]", "123");
    assert.equal(
      await a
        .locator("#passwordForm [name=next]")
        .evaluate((el) => el.checkValidity()),
      false,
    );
    pass = "테스트4";
    await a.fill("#passwordForm [name=current]", "invalid");
    await a.fill("#passwordForm [name=next]", pass);
    await a.fill("#passwordForm [name=confirm]", pass);
    await a.click("#passwordForm .accent");
    await a.getByText("현재 비밀번호를 확인하세요.").waitFor();
    await a.fill("#passwordForm [name=current]", bootstrap);
    await a.click("#passwordForm .accent");
    await a.getByText("비밀번호 변경 완료").waitFor();
    await previous.waitForSelector("#login:visible");
    await previous.setViewportSize({ width: 390, height: 790 });
    await previous.click("#loginSettings");
    await previous.click("#changePassword");
    await previous.fill("#passwordForm [name=current]", pass);
    pass = "abcd";
    await previous.fill("#passwordForm [name=next]", pass);
    await previous.fill("#passwordForm [name=confirm]", pass);
    await previous.click("#passwordForm .accent");
    await previous.waitForSelector("#headerSettings:visible");
    await previous.click("#headerSettings");
    await previous.click("#changePassword");
    await previous.waitForSelector("#passwordDialog:visible");
    await previous.click("#cancelPassword");
    await previous.close();
    await a.waitForSelector("#login:visible");
    await a.fill("#login input", pass);
    await a.click("#login .accent");
    await wait(a, "READY=" + pid);
    assert.equal(
      (
        await fetch(url + "/login", {
          method: "POST",
          headers: { origin: url },
          body: bootstrap,
        })
      ).status,
      401,
    );
    assert.ok(!readFileSync(dir + "/login-password", "utf8").includes(pass));
    const b = await open(900);
    await wait(b, "READY=" + pid);
    assert.equal(await b.innerText("#role"), "보기 전용");
    assert.equal(await b.isDisabled("#stop"), true);
    await b.evaluate(async () => {
      const socket = new WebSocket("ws://" + location.host + "/ws");
      await new Promise((resolve, reject) => {
        socket.onmessage = ({ data }) => {
          const m = JSON.parse(data);
          if (m.type === "error") return resolve();
          if (m.type === "list") {
            const t = m.items[0];
            socket.send(
              JSON.stringify({
                type: "stop",
                op: crypto.randomUUID(),
                rev: m.rev,
                item: t.id,
                run: t.run,
                epoch: 1,
              }),
            );
          } else reject(Error(m.type));
        };
      });
      socket.close();
    });
    await b.evaluate(async () => {
      const s = new WebSocket("ws://" + location.host + "/ws");
      let sent = false;
      await new Promise((resolve, reject) => {
        s.onmessage = ({ data }) => {
          const m = JSON.parse(data);
          if (m.type === "conflict") return resolve();
          if (m.type === "list" && !sent) {
            sent = true;
            s.send(
              JSON.stringify({
                type: "group",
                name: "stale",
                group: "home",
                op: crypto.randomUUID(),
                rev: m.rev - 1,
              }),
            );
          } else if (m.groups?.some((g) => g.name === "stale"))
            reject(Error("stale write"));
        };
      });
      s.close();
    });
    const w = await a.locator(".xterm-screen").boundingBox();
    await b.setViewportSize({ width: 810, height: 680 });
    await b.waitForTimeout(300);
    assert.deepEqual(await a.locator(".xterm-screen").boundingBox(), w);
    await b.click("#history");
    await b.waitForFunction(() =>
      document.querySelector("pre").innerText.includes("6900"),
    );
    await b.click("#close");
    await b.evaluate(() =>
      localStorage.setItem(
        "any27-edit-" + crypto.randomUUID(),
        JSON.stringify({
          type: "group",
          data: { name: "테스트", group: "home" },
        }),
      ),
    );
    await b.reload();
    await b.waitForSelector("#retry:visible");
    await b.click("#discard");
    await b.click("#take");
    await a.waitForFunction(
      () => document.querySelector("#role").innerText === "보기 전용",
    );
    await type(b, "echo '한글 출력 확인'; stty size");
    await wait(a, "한글 출력 확인");
    await wait(b, "한글 출력 확인");
    if (process.env.ANY_SCREENSHOT)
      await a.screenshot({ path: process.env.ANY_SCREENSHOT });
    a.once("dialog", (d) => d.accept("개발"));
    await a.click("#group");
    await b.getByText("▾ 개발").waitFor();
    await b.locator("nav select").selectOption({ label: "개발" });
    await b.waitForFunction(
      () =>
        document.querySelector("nav select").selectedIndex === 1 &&
        document.querySelector("#status").innerText === "저장됨",
    );
    await b.close();
    await a.reload();
    await a.waitForSelector(".xterm-screen:visible");
    assert.equal(
      await a.locator("nav select").evaluate((e) => e.selectedIndex),
      1,
    );
    await create(a, "Persist");
    await type(a, "echo MUX=$$");
    await a.waitForFunction(() =>
      /MUX=\d+/.test(document.querySelector(".xterm-rows")?.innerText),
    );
    const mpid = (await screen(a)).match(/MUX=(\d+)/)[1];
    console.log("web restart", pid, mpid);
    for (let i = 0; i < 10; i++) {
      proc.kill("SIGUSR2");
      await once(proc.stdout, "data");
      const p = await open(1200);
      await wait(p, "READY=" + pid);
      await p.getByText("● Persist").click();
      await wait(p, "MUX=" + mpid);
      await p.close();
    }
    await a.close();
    await stop();
    await launch();
    const p = await open(1100);
    await p.getByText("● Persist").click();
    await p.waitForSelector(".xterm-screen:visible");
    await type(p, "echo AGAIN=$$");
    await wait(p, "AGAIN=" + mpid);
    await p.close();
    await stop();
    const tm = (...args) =>
      execFileSync("tmux", ["-S", dir + "/mux", ...args], {
        encoding: "utf8",
      }).trim();
    tm("kill-server");
    const db = new DatabaseSync(dir + "/workspace.db");
    const old = JSON.parse(db.prepare("SELECT body FROM catalog").get().body);
    const t = old.items.find((i) => i.persist);
    t.boot = "previous-boot";
    if (process.env.ANY_MISSING_FOLDER) t.cwd = dir + "/external-project";
    db.prepare("UPDATE catalog SET body=?").run(JSON.stringify(old));
    db.close();
    await launch();
    const q = await open(1100);
    if (process.env.ANY_MISSING_FOLDER) {
      await q.getByText("○ Persist").click();
      await q.getByText("복원 대기", { exact: true }).waitFor();
      mkdirSync(t.cwd);
      await q.click("#restart");
    } else await q.getByText("● Persist").click();
    await q.getByText("재부팅 후 새 실행").waitFor();
    assert.equal(
      await q
        .locator("nav select")
        .last()
        .evaluate((e) => e.selectedOptions[0].text),
      "개발",
    );
    assert.equal(
      tm("list-sessions", "-F", "#{session_name}").split("\n").length,
      1,
    );
    assert.notEqual(tm("list-sessions", "-F", "#{session_name}"), "a" + t.run);
    assert.doesNotMatch(await screen(q), /AGAIN=/);
    await type(q, "echo REBOOT=$$");
    await q.waitForFunction(() =>
      /REBOOT=\d+/.test(document.querySelector(".xterm-rows")?.innerText),
    );
    const newPid = (await screen(q)).match(/REBOOT=(\d+)/)[1];
    assert.notEqual(newPid, mpid);
    await q.close();
    await stop();
    await launch();
    assert.equal(tm("list-panes", "-a", "-F", "#{pane_pid}"), newPid);
    const z = await open(900);
    await z.getByText("● Persist").click();
    await z.getByText("재부팅 후 새 실행").waitFor();
    z.once("dialog", (d) => d.accept());
    await z.click("#stop");
    await z.getByText("○ Persist").waitFor();
    z.once("dialog", (d) => d.accept());
    await z.click("#stop");
    await z.getByText("○ Persist").waitFor({ state: "detached" });
    await z.getByText("○ Normal").click();
    z.once("dialog", (d) => d.accept());
    await z.click("#restart");
    await z.getByText("● Normal").waitFor();
    await z.click("#logout");
    await z.waitForSelector("#login:visible");
  } finally {
    await browser?.close();
    if (proc?.exitCode === null && !proc.signalCode) await stop();
    try {
      execFileSync("tmux", ["-S", dir + "/mux", "kill-server"], {
        stdio: "ignore",
      });
    } catch {}
    rmSync(dir, { recursive: true, force: true });
    assert.deepEqual(errors, []);
  }
});
