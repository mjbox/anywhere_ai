import express, { type ErrorRequestHandler, type Request, type Response } from "express";
import path from "node:path";
import { createAuthMiddleware } from "./auth.js";
import {
  InvalidSessionNameError,
  SessionNotFoundError,
  SessionNotRunningError,
  SessionStillRunningError,
  type SessionManager
} from "./session-manager.js";

export interface CreateAppOptions {
  adminToken: string;
  sessionManager: SessionManager;
  staticDir?: string;
}

export function createApp({ adminToken, sessionManager, staticDir }: CreateAppOptions) {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json());
  app.use("/api", createAuthMiddleware(adminToken));

  app.get("/api/sessions", (_request, response) => {
    response.json({ sessions: sessionManager.listSessions() });
  });

  app.post("/api/sessions", (request, response, next) => {
    try {
      const body = parseCreateSessionBody(request.body);
      const session = sessionManager.createSession(body);
      response.status(201).json({ session });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/sessions/:id", (request, response, next) => {
    try {
      const session = sessionManager.getSession(request.params.id);
      if (!session) throw new SessionNotFoundError(request.params.id);
      response.json({ session });
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/sessions/:id", (request, response, next) => {
    try {
      const name = parseRenameSessionBody(request.body);
      response.json({ session: sessionManager.renameSession(request.params.id, name) });
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/sessions/:id/record", (request, response, next) => {
    try {
      response.json({ session: sessionManager.removeSession(request.params.id) });
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/sessions/:id", (request, response, next) => {
    try {
      response.json({ session: sessionManager.killSession(request.params.id) });
    } catch (error) {
      next(error);
    }
  });

  if (staticDir) {
    app.use(express.static(staticDir));
    app.use((request, response, next) => {
      if (shouldServeClient(request)) {
        response.sendFile(path.join(staticDir, "index.html"));
        return;
      }
      next();
    });
  }

  app.use(createErrorHandler());
  return app;
}

function parseCreateSessionBody(body: unknown): { name?: string; cols?: number; rows?: number } {
  if (!body || typeof body !== "object") return {};
  const input = body as Record<string, unknown>;
  return {
    name: typeof input.name === "string" ? input.name : undefined,
    cols: readPositiveInteger(input.cols),
    rows: readPositiveInteger(input.rows)
  };
}

function parseRenameSessionBody(body: unknown): string {
  if (!body || typeof body !== "object") throw new InvalidSessionNameError();
  const input = body as Record<string, unknown>;
  if (typeof input.name !== "string") throw new InvalidSessionNameError();
  return input.name;
}

function readPositiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}

function shouldServeClient(request: Request): boolean {
  return request.method === "GET" && !request.path.startsWith("/api") && !request.path.startsWith("/ws") && Boolean(request.accepts("html"));
}

function createErrorHandler(): ErrorRequestHandler {
  return (error: unknown, _request: Request, response: Response, _next) => {
    if (error instanceof SessionNotFoundError) {
      response.status(404).json({ error: error.message });
      return;
    }

    if (error instanceof SessionNotRunningError) {
      response.status(409).json({ error: error.message });
      return;
    }

    if (error instanceof SessionStillRunningError) {
      response.status(409).json({ error: error.message });
      return;
    }

    if (error instanceof InvalidSessionNameError) {
      response.status(400).json({ error: error.message });
      return;
    }

    response.status(500).json({ error: "Internal server error" });
  };
}
