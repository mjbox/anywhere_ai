import http from "node:http";
import { readFileSync } from "node:fs";
import { randomBytes, timingSafeEqual, randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";
const port = Number(process.env.ANY_PORT || 7327);
const host = "127.0.0.1:" + port;
const origin = process.env.ANY_ORIGIN || "http://" + host;
const origins = new Map(
  [
    ["http://" + host, "http://" + host],
    [origin, origin],
  ].map(([, v]) => [new URL(v).host, v]),
);
import { scrypt } from "node:crypto";
import { promisify } from "node:util";
import { writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
const derive = (value, salt) =>
  promisify(scrypt)(value, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
async function matches(value) {
  if (password.toString().startsWith("scrypt-v1:")) {
    const [, salt, hash] = password.toString().split(":");
    return timingSafeEqual(await derive(value, salt), Buffer.from(hash, "hex"));
  }
  return value.length === password.length && timingSafeEqual(value, password);
}
let verifying = false;
let password = Buffer.from(process.env.ANY_PASSWORD);
const tokens = new Map(),
  peers = new Map();
const files = new Map(
  Object.entries({
    "/": "src/index.html",
    "/app.js": "src/app.js",
    "/style.css": "src/style.css",
    "/term.js": "node_modules/@xterm/xterm/lib/xterm.js",
    "/term.css": "node_modules/@xterm/xterm/css/xterm.css",
  }).map(([url, file]) => [
    url,
    readFileSync(new URL("../" + file, import.meta.url)),
  ]),
);
const socketServer = new WebSocketServer({ noServer: true, maxPayload: 65536 });
const key = "any27_" + port;
function token(req) {
  return req.headers.cookie
    ?.split("; ")
    .find((c) => c.startsWith(key + "="))
    ?.slice(key.length + 1);
}
function allowed(req) {
  return (
    origins.has(req.headers.host) &&
    req.headers.origin === origins.get(req.headers.host)
  );
}
function valid(req) {
  return tokens.get(token(req)) > Date.now();
}
function revoke(id) {
  tokens.delete(id);
  for (const ws of peers.values()) if (ws.token === id) ws.terminate();
}
let attempts = [];
const server = http.createServer(async (req, res) => {
  const origin = origins.get(req.headers.host);
  if (!origin) {
    res.writeHead(403);
    return res.end();
  }
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; connect-src 'self' " +
      origin.replace(/^http/, "ws") +
      "; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  );
  res.setHeader("Cache-Control", "no-store");
  const end = (status) => {
    res.writeHead(status);
    res.end();
  };

  if (req.method === "GET" && files.has(req.url)) {
    res.setHeader(
      "Content-Type",
      (req.url === "/"
        ? "text/html"
        : req.url.endsWith("css")
          ? "text/css"
          : "text/javascript") + "; charset=utf-8",
    );
    return res.end(files.get(req.url));
  }
  if (req.method !== "POST" || !allowed(req)) return end(403);
  if (req.url === "/logout") {
    revoke(token(req));
    return end(204);
  }
  if (req.url === "/check") return end(valid(req) ? 204 : 401);
  const change = req.url === "/password";
  if (change && !valid(req)) return end(401);
  if (!change && req.url !== "/login") return end(404);
  attempts = attempts.filter((t) => Date.now() - t < 60000);
  if (attempts.length >= 15) return end(429);
  attempts.push(Date.now());
  let bytes = [];
  try {
    let n = 0;
    for await (const chunk of req) {
      if ((n += chunk.length) > (change ? 8192 : 512)) return end(413);
      bytes.push(chunk);
    }
  } catch {
    return end(400);
  }
  const body = Buffer.concat(bytes);
  if (verifying) return end(429);
  verifying = true;
  try {
    if (change) {
      let form;
      try {
        form = JSON.parse(body.toString());
      } catch {
        return end(400);
      }
      if (
        typeof form?.current !== "string" ||
        typeof form.next !== "string" ||
        Array.from(form.next).length < 4 ||
        Buffer.byteLength(form.next) > 512 ||
        form.next === form.current ||
        !form.next.trim()
      )
        return end(400);
      if (!(await matches(Buffer.from(form.current)))) return end(403);
      const salt = randomBytes(16).toString("hex");
      const hash = await derive(form.next, salt);
      if (!valid(req)) return end(401);
      const path = join(process.env.ANY_DIR, "login-password");
      const tmp = path + "." + randomUUID();
      const encoded = "scrypt-v1:" + salt + ":" + hash.toString("hex");
      writeFileSync(tmp, encoded, { flag: "wx", mode: 0o600, flush: true });
      renameSync(tmp, path);
      password = Buffer.from(encoded);
      for (const id of tokens.keys()) if (id !== token(req)) revoke(id);
      return end(204);
    }
    if (!(await matches(body))) return end(401);
  } catch {
    return end(500);
  } finally {
    verifying = false;
  }
  revoke(token(req));
  const id = randomBytes(32).toString("hex");
  tokens.set(id, Date.now() + 43200000);
  res.setHeader(
    "Set-Cookie",
    key +
      "=" +
      id +
      "; HttpOnly; SameSite=Strict; Path=/" +
      (origin.startsWith("https:") ? "; Secure" : ""),
  );
  end(204);
});
server.on("upgrade", (req, s, head) => {
  if (req.url !== "/ws" || !allowed(req) || !valid(req)) return s.destroy();
  socketServer.handleUpgrade(req, s, head, (ws) => {
    const id = randomUUID();
    ws.on("error", () => ws.terminate());
    ws.token = token(req);
    peers.set(id, ws);
    const send = (data) => {
      if (!process.connected) return;
      process.send({ id, data }, (err) => {
        if (!err) return;
        if (err.code === "EPIPE" || err.code === "ERR_IPC_CHANNEL_CLOSED")
          process.exit(0);
        throw err;
      });
    };
    ws.on("message", (raw) => {
      if (!valid(req)) return ws.terminate();
      try {
        const data = JSON.parse(raw);
        if (data && typeof data === "object") send(data);
      } catch {
        ws.terminate();
      }
    });
    ws.on("close", () => {
      peers.delete(id);
      send(null);
    });
    send({ type: "list" });
  });
});
setInterval(() => {
  for (const [id, t] of tokens) if (t <= Date.now()) revoke(id);
}, 5000);
process.on("message", ({ id, data }) => {
  const ws = peers.get(id);
  if (!ws) return;
  if (ws.bufferedAmount > 1048576) return ws.terminate();
  ws.send(JSON.stringify(data));
});
process.on("disconnect", () => process.exit());
server.listen(port, "127.0.0.1", () => console.log("Anywhere  " + origin));
