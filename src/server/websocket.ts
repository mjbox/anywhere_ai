import type http from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import { extractBearerToken, isAuthorizedToken, readTokenFromUrl } from "./auth.js";
import { SessionNotFoundError, type SessionManager, type SessionSnapshot } from "./session-manager.js";

export interface AttachWebSocketOptions {
  server: http.Server;
  adminToken: string;
  sessionManager: SessionManager;
}

type ClientMessage =
  | { type: "input"; data: string }
  | { type: "resize"; cols: number; rows: number };

export function attachWebSocketHandlers({ server, adminToken, sessionManager }: AttachWebSocketOptions): void {
  const sessionServer = new WebSocketServer({ noServer: true });
  const eventServer = new WebSocketServer({ noServer: true });

  sessionServer.on("connection", (socket, request) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    const id = decodeURIComponent(url.pathname.replace(/^\/ws\/sessions\//, ""));
    handleSessionSocket(socket, id, sessionManager);
  });

  eventServer.on("connection", (socket) => {
    handleEventSocket(socket, sessionManager);
  });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (!isWebSocketAuthorized(request, adminToken)) {
      rejectUpgrade(socket, 401, "Unauthorized");
      return;
    }

    if (url.pathname.startsWith("/ws/sessions/")) {
      sessionServer.handleUpgrade(request, socket, head, (webSocket) => {
        sessionServer.emit("connection", webSocket, request);
      });
      return;
    }

    if (url.pathname === "/ws/events") {
      eventServer.handleUpgrade(request, socket, head, (webSocket) => {
        eventServer.emit("connection", webSocket, request);
      });
      return;
    }

    rejectUpgrade(socket, 404, "Not Found");
  });
}

function handleSessionSocket(socket: WebSocket, id: string, sessionManager: SessionManager): void {
  const session = sessionManager.getSession(id);
  if (!session) {
    sendJson(socket, { type: "error", message: new SessionNotFoundError(id).message });
    socket.close(1008, "Session not found");
    return;
  }

  sendSessionState(socket, session);
  const scrollback = sessionManager.getScrollback(id);
  if (scrollback) sendJson(socket, { type: "output", data: scrollback });

  const detachOutput = sessionManager.attach(id, (data) => sendJson(socket, { type: "output", data }));
  const detachExit = sessionManager.onSessionExit((event) => {
    if (event.session.id === id) sendJson(socket, { type: "exit", session: event.session });
  });

  socket.on("message", (raw) => {
    try {
      const message = JSON.parse(String(raw)) as ClientMessage;
      if (message.type === "input" && typeof message.data === "string") {
        sessionManager.write(id, message.data);
        return;
      }

      if (message.type === "resize" && isPositiveInteger(message.cols) && isPositiveInteger(message.rows)) {
        sessionManager.resize(id, message.cols, message.rows);
      }
    } catch (error) {
      sendJson(socket, { type: "error", message: error instanceof Error ? error.message : "Invalid websocket message" });
    }
  });

  socket.on("close", () => {
    detachOutput();
    detachExit();
  });
}

function handleEventSocket(socket: WebSocket, sessionManager: SessionManager): void {
  const detachOutput = sessionManager.onSessionOutput((event) => {
    sendJson(socket, { type: "session-output", session: event.session });
  });
  const detachExit = sessionManager.onSessionExit((event) => {
    sendJson(socket, { type: "session-exit", session: event.session });
  });
  const detachUpdate = sessionManager.onSessionUpdate((event) => {
    sendJson(socket, { type: "session-update", session: event.session });
  });
  const detachRemove = sessionManager.onSessionRemove((event) => {
    sendJson(socket, { type: "session-remove", session: event.session });
  });

  socket.on("close", () => {
    detachOutput();
    detachExit();
    detachUpdate();
    detachRemove();
  });
}

function sendSessionState(socket: WebSocket, session: SessionSnapshot): void {
  sendJson(socket, { type: "session", session });
}

function sendJson(socket: WebSocket, value: unknown): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(value));
}

function isWebSocketAuthorized(request: http.IncomingMessage, adminToken: string): boolean {
  const token = readTokenFromUrl(request.url) ?? extractBearerToken(request.headers.authorization);
  return isAuthorizedToken(token, adminToken);
}

function rejectUpgrade(socket: Duplex, statusCode: number, message: string): void {
  socket.write(`HTTP/1.1 ${statusCode} ${message}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}
