import { describe, expect, test, vi } from "vitest";
import { SessionManager } from "../../src/server/session-manager";
import type { PtyFactory, PtyProcess } from "../../src/server/pty";

class FakePty implements PtyProcess {
  private dataHandlers = new Set<(data: string) => void>();
  private exitHandlers = new Set<(event: { exitCode: number; signal?: number }) => void>();
  public pid = 1234;
  public writes: string[] = [];
  public resizes: Array<{ cols: number; rows: number }> = [];
  public killed = false;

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

  resize(cols: number, rows: number): void {
    this.resizes.push({ cols, rows });
  }

  kill(): void {
    this.killed = true;
    this.emitExit(0);
  }

  emitData(data: string): void {
    for (const handler of this.dataHandlers) handler(data);
  }

  emitExit(exitCode: number, signal?: number): void {
    for (const handler of this.exitHandlers) handler({ exitCode, signal });
  }
}

function createManager() {
  const spawned: FakePty[] = [];
  const factory: PtyFactory = vi.fn(() => {
    const pty = new FakePty();
    spawned.push(pty);
    return pty;
  });

  const manager = new SessionManager({
    shell: "/bin/zsh",
    cwd: "/tmp",
    env: { TERM: "xterm-256color" },
    ptyFactory: factory,
    now: () => new Date("2026-06-28T10:00:00.000Z")
  });

  return { manager, factory, spawned };
}

function createManagerWithCwdResolver(cwdResolver: (pid: number) => Promise<string | undefined>) {
  const spawned: FakePty[] = [];
  const factory: PtyFactory = vi.fn(() => {
    const pty = new FakePty();
    spawned.push(pty);
    return pty;
  });

  const manager = new SessionManager({
    shell: "/bin/zsh",
    cwd: "/tmp",
    env: { TERM: "xterm-256color" },
    ptyFactory: factory,
    cwdResolver,
    now: () => new Date("2026-06-28T10:00:00.000Z")
  });

  return { manager, factory, spawned };
}

describe("SessionManager", () => {
  test("creates a running PTY session with a readable snapshot", () => {
    const { manager, factory } = createManager();

    const session = manager.createSession({ name: "Codex", cols: 100, rows: 40 });

    expect(session).toMatchObject({
      name: "Codex",
      status: "running",
      shell: "/bin/zsh",
      cwd: "/tmp"
    });
    expect(session.id).toHaveLength(36);
    expect(factory).toHaveBeenCalledWith({
      shell: "/bin/zsh",
      cwd: "/tmp",
      env: { TERM: "xterm-256color" },
      cols: 100,
      rows: 40
    });
    expect(manager.listSessions()).toEqual([session]);
  });

  test("streams output to subscribers and records scrollback", () => {
    const { manager, spawned } = createManager();
    const session = manager.createSession({ name: "Agent" });
    const received: string[] = [];

    const dispose = manager.attach(session.id, (data) => received.push(data));
    spawned[0].emitData("hello");
    spawned[0].emitData(" world");
    dispose();
    spawned[0].emitData(" ignored by subscriber");

    expect(received).toEqual(["hello", " world"]);
    expect(manager.getScrollback(session.id)).toBe("hello world ignored by subscriber");
    expect(manager.getSession(session.id)?.lastOutputAt).toBe("2026-06-28T10:00:00.000Z");
  });

  test("updates session cwd from the PTY process after output", async () => {
    const { manager, spawned } = createManagerWithCwdResolver(async (pid) => {
      expect(pid).toBe(1234);
      return "/tmp/project";
    });
    const session = manager.createSession({ name: "Agent" });
    const updates: string[] = [];
    manager.onSessionUpdate((event) => updates.push(event.session.cwd));

    spawned[0].emitData("% ");

    await vi.waitFor(() => expect(manager.getSession(session.id)?.cwd).toBe("/tmp/project"));
    expect(updates).toEqual(["/tmp/project"]);
  });

  test("writes input, resizes, and terminates a selected session", () => {
    const { manager, spawned } = createManager();
    const session = manager.createSession({ name: "Shell" });

    manager.write(session.id, "npm test\r");
    manager.resize(session.id, 120, 32);
    const killed = manager.killSession(session.id);

    expect(spawned[0].writes).toEqual(["npm test\r"]);
    expect(spawned[0].resizes).toEqual([{ cols: 120, rows: 32 }]);
    expect(killed.status).toBe("exited");
    expect(spawned[0].killed).toBe(true);
  });

  test("permanently removes an exited session from the session list", () => {
    const { manager } = createManager();
    const session = manager.createSession({ name: "Done" });
    manager.killSession(session.id);

    const removed = manager.removeSession(session.id);

    expect(removed.id).toBe(session.id);
    expect(manager.listSessions()).toEqual([]);
  });

  test("does not permanently remove a running session", () => {
    const { manager } = createManager();
    const session = manager.createSession({ name: "Running" });

    expect(() => manager.removeSession(session.id)).toThrow(/Terminate session before removing it/);
    expect(manager.listSessions()).toHaveLength(1);
  });

  test("renames an existing session without restarting its PTY", () => {
    const { manager, spawned } = createManager();
    const session = manager.createSession({ name: "Old name" });

    const renamed = manager.renameSession(session.id, "New name");

    expect(renamed.name).toBe("New name");
    expect(manager.getSession(session.id)?.name).toBe("New name");
    expect(spawned).toHaveLength(1);
    expect(spawned[0].killed).toBe(false);
  });

  test("rejects blank session names", () => {
    const { manager } = createManager();
    const session = manager.createSession({ name: "Shell" });

    expect(() => manager.renameSession(session.id, "   ")).toThrow(/Session name is required/);
  });

  test("throws a typed not-found error for unknown sessions", () => {
    const { manager } = createManager();

    expect(() => manager.write("missing", "ls\r")).toThrow(/Session not found/);
    expect(() => manager.killSession("missing")).toThrow(/Session not found/);
    expect(() => manager.removeSession("missing")).toThrow(/Session not found/);
  });
});
