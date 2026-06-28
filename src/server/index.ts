import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createCwdResolver } from "./cwd-resolver.js";
import { loadEnvFile } from "./env-file.js";
import { createNodePtyFactory } from "./node-pty-adapter.js";
import { SessionManager } from "./session-manager.js";
import { attachWebSocketHandlers } from "./websocket.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

loadEnvFile();
const config = loadConfig();
const staticDir = path.resolve(__dirname, "../client");
const sessionManager = new SessionManager({
  shell: config.shell,
  cwd: config.cwd,
  env: { TERM: "xterm-256color" },
  ptyFactory: createNodePtyFactory(),
  cwdResolver: createCwdResolver()
});

const app = createApp({
  adminToken: config.adminToken,
  sessionManager,
  staticDir: fs.existsSync(path.join(staticDir, "index.html")) ? staticDir : undefined
});
const server = http.createServer(app);
attachWebSocketHandlers({ server, adminToken: config.adminToken, sessionManager });

server.listen(config.port, config.host, () => {
  console.log(`anywhere_ai listening on http://${config.host}:${config.port}`);
});

function shutdown(): void {
  sessionManager.shutdown();
  server.close(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
