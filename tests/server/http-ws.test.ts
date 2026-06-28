import http from "node:http";
import { afterEach, describe, expect, test, vi } from "vitest";
import WebSocket from "ws";
import { createApp } from "../../src/server/app";
import { attachWebSocketHandlers } from "../../src/server/websocket";
import { SessionManager } from "../../src/server/session-manager";
import type { PtyFactory, PtyProcess } from "../../src/server/pty";

class FakePty implements PtyProcess {
  private dataHandlers = new Set<(data: string) => void>();
  private exitHandlers = new Set<(event: { exitCode: number; signal?: number }) => void>();
  public pid = 4321;
  public writes: string[] = [];

  onData(handler: (data: string) => void): { dispose: () => void } {
    this.dataHandlers.add(handler);
    return { dispose: () => this.dataHandlers.delete(handler) };
  }

  onExit(handler: (event: { exitCode: number; signal?: number }) => void): { dispose: () => void } {
    this.exitHandlers.add(handler);
    return { dispose: () => this.exitHandlers.delete(handler) };
  }

  write(data: string): void {
    this.writes.push(data);
  }

  resize(): void {}

  kill(): void {
    for (const handler of this.exitHandlers) handler({ exitCode: 0 });
  }

  emitData(data: string): void {
    for (const handler of this.dataHandlers) handler(data);
  }
}

const servers: http.Server[] = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        })
    )
  );
});

async function startTestServer(options: { cwdResolver?: (pid: number) => Promise<string | undefined> } = {}) {
  const spawned: FakePty[] = [];
  const factory: PtyFactory = () => {
    const pty = new FakePty();
    spawned.push(pty);
    return pty;
  };
  const sessionManager = new SessionManager({
    shell: "/bin/zsh",
    cwd: "/tmp",
    env: {},
    ptyFactory: factory,
    cwdResolver: options.cwdResolver
  });
  const app = createApp({ adminToken: "secret", sessionManager });
  const server = http.createServer(app);
  attachWebSocketHandlers({ server, adminToken: "secret", sessionManager });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  servers.push(server);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected TCP address");
  return { baseUrl: `http://127.0.0.1:${address.port}`, wsUrl: `ws://127.0.0.1:${address.port}`, spawned };
}

async function readMessage(ws: WebSocket) {
  return await new Promise<Record<string, unknown>>((resolve) => {
    ws.once("message", (raw) => resolve(JSON.parse(String(raw)) as Record<string, unknown>));
  });
}

async function readMessages(ws: WebSocket, count: number) {
  return await new Promise<Array<Record<string, unknown>>>((resolve) => {
    const messages: Array<Record<string, unknown>> = [];
    const onMessage = (raw: WebSocket.RawData) => {
      messages.push(JSON.parse(String(raw)) as Record<string, unknown>);
      if (messages.length === count) {
        ws.off("message", onMessage);
        resolve(messages);
      }
    };
    ws.on("message", onMessage);
  });
}

async function closeWebSocket(ws: WebSocket): Promise<void> {
  if (ws.readyState === WebSocket.CLOSED) return;
  await new Promise<void>((resolve) => {
    ws.once("close", resolve);
    ws.close();
  });
}

describe("HTTP and WebSocket server", () => {
  test("requires the admin token for session APIs", async () => {
    const { baseUrl } = await startTestServer();

    const rejected = await fetch(`${baseUrl}/api/sessions`);
    const accepted = await fetch(`${baseUrl}/api/sessions`, {
      headers: { authorization: "Bearer secret" }
    });

    expect(rejected.status).toBe(401);
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toEqual({ sessions: [] });
  });

  test("creates a session and bridges websocket input/output", async () => {
    const { baseUrl, wsUrl, spawned } = await startTestServer();

    const created = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: { authorization: "Bearer secret", "content-type": "application/json" },
      body: JSON.stringify({ name: "Codex" })
    });
    expect(created.status).toBe(201);
    const body = (await created.json()) as { session: { id: string } };

    const ws = new WebSocket(`${wsUrl}/ws/sessions/${body.session.id}?token=secret`);
    const initialMessage = readMessage(ws);
    await new Promise<void>((resolve) => ws.once("open", resolve));
    expect(await initialMessage).toMatchObject({ type: "session" });

    try {
      ws.send(JSON.stringify({ type: "input", data: "echo hi\r" }));
      await vi.waitFor(() => expect(spawned[0].writes).toEqual(["echo hi\r"]));

      const outputPromise = readMessage(ws);
      spawned[0].emitData("hi\r\n");
      expect(await outputPromise).toEqual({ type: "output", data: "hi\r\n" });
    } finally {
      await closeWebSocket(ws);
    }
  });

  test("renames a session through the authenticated API", async () => {
    const { baseUrl } = await startTestServer();
    const created = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: { authorization: "Bearer secret", "content-type": "application/json" },
      body: JSON.stringify({ name: "Original" })
    });
    const body = (await created.json()) as { session: { id: string } };

    const renamed = await fetch(`${baseUrl}/api/sessions/${body.session.id}`, {
      method: "PATCH",
      headers: { authorization: "Bearer secret", "content-type": "application/json" },
      body: JSON.stringify({ name: "Renamed" })
    });

    expect(renamed.status).toBe(200);
    await expect(renamed.json()).resolves.toMatchObject({
      session: { id: body.session.id, name: "Renamed" }
    });
  });

  test("permanently removes an exited session through the authenticated API", async () => {
    const { baseUrl } = await startTestServer();
    const created = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: { authorization: "Bearer secret", "content-type": "application/json" },
      body: JSON.stringify({ name: "Done" })
    });
    const body = (await created.json()) as { session: { id: string } };
    await fetch(`${baseUrl}/api/sessions/${body.session.id}`, {
      method: "DELETE",
      headers: { authorization: "Bearer secret" }
    });

    const removed = await fetch(`${baseUrl}/api/sessions/${body.session.id}/record`, {
      method: "DELETE",
      headers: { authorization: "Bearer secret" }
    });
    const listed = await fetch(`${baseUrl}/api/sessions`, {
      headers: { authorization: "Bearer secret" }
    });

    expect(removed.status).toBe(200);
    await expect(removed.json()).resolves.toMatchObject({
      session: { id: body.session.id, status: "exited" }
    });
    await expect(listed.json()).resolves.toEqual({ sessions: [] });
  });

  test("rejects permanent removal while a session is still running", async () => {
    const { baseUrl } = await startTestServer();
    const created = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: { authorization: "Bearer secret", "content-type": "application/json" },
      body: JSON.stringify({ name: "Running" })
    });
    const body = (await created.json()) as { session: { id: string } };

    const removed = await fetch(`${baseUrl}/api/sessions/${body.session.id}/record`, {
      method: "DELETE",
      headers: { authorization: "Bearer secret" }
    });

    expect(removed.status).toBe(409);
    await expect(removed.json()).resolves.toEqual({
      error: "Terminate session before removing it"
    });
  });

  test("emits session update events when cwd changes", async () => {
    const { baseUrl, wsUrl, spawned } = await startTestServer({
      cwdResolver: async (pid) => {
        expect(pid).toBe(4321);
        return "/tmp/changed";
      }
    });
    const events = new WebSocket(`${wsUrl}/ws/events?token=secret`);
    await new Promise<void>((resolve) => events.once("open", resolve));
    const created = await fetch(`${baseUrl}/api/sessions`, {
      method: "POST",
      headers: { authorization: "Bearer secret", "content-type": "application/json" },
      body: JSON.stringify({ name: "Cwd" })
    });
    const body = (await created.json()) as { session: { id: string } };

    const eventMessages = readMessages(events, 2);
    spawned[0].emitData("% ");
    const messages = await eventMessages;

    expect(messages).toContainEqual({
      type: "session-update",
      session: expect.objectContaining({ id: body.session.id, cwd: "/tmp/changed" })
    });
    await closeWebSocket(events);
  });
});
