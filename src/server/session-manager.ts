import { randomUUID } from "node:crypto";
import type { CwdResolver } from "./cwd-resolver.js";
import type { Disposable, PtyFactory, PtyProcess } from "./pty.js";

export type SessionStatus = "running" | "exited";

export interface SessionSnapshot {
  id: string;
  name: string;
  shell: string;
  cwd: string;
  status: SessionStatus;
  createdAt: string;
  lastOutputAt: string | null;
  exitCode: number | null;
  signal: number | null;
}

export interface CreateSessionInput {
  name?: string;
  cols?: number;
  rows?: number;
}

export interface SessionOutputEvent {
  session: SessionSnapshot;
  data: string;
}

export interface SessionExitEvent {
  session: SessionSnapshot;
}

export interface SessionUpdateEvent {
  session: SessionSnapshot;
}

export interface SessionRemoveEvent {
  session: SessionSnapshot;
}

interface SessionRecord {
  snapshot: SessionSnapshot;
  pty: PtyProcess;
  scrollback: string;
  outputListeners: Set<(data: string) => void>;
  subscriptions: Disposable[];
  cwdRefreshInFlight: boolean;
  cwdRefreshPending: boolean;
}

export class SessionNotFoundError extends Error {
  constructor(id: string) {
    super(`Session not found: ${id}`);
    this.name = "SessionNotFoundError";
  }
}

export class SessionNotRunningError extends Error {
  constructor(id: string) {
    super(`Session is not running: ${id}`);
    this.name = "SessionNotRunningError";
  }
}

export class InvalidSessionNameError extends Error {
  constructor() {
    super("Session name is required");
    this.name = "InvalidSessionNameError";
  }
}

export class SessionStillRunningError extends Error {
  constructor() {
    super("Terminate session before removing it");
    this.name = "SessionStillRunningError";
  }
}

export interface SessionManagerOptions {
  shell: string;
  cwd: string;
  env: NodeJS.ProcessEnv;
  ptyFactory: PtyFactory;
  cwdResolver?: CwdResolver;
  now?: () => Date;
  maxScrollbackChars?: number;
}

export class SessionManager {
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly outputEventListeners = new Set<(event: SessionOutputEvent) => void>();
  private readonly exitEventListeners = new Set<(event: SessionExitEvent) => void>();
  private readonly updateEventListeners = new Set<(event: SessionUpdateEvent) => void>();
  private readonly removeEventListeners = new Set<(event: SessionRemoveEvent) => void>();
  private readonly now: () => Date;
  private readonly maxScrollbackChars: number;
  private nextSessionNumber = 1;

  constructor(private readonly options: SessionManagerOptions) {
    this.now = options.now ?? (() => new Date());
    this.maxScrollbackChars = options.maxScrollbackChars ?? 200_000;
  }

  createSession(input: CreateSessionInput = {}): SessionSnapshot {
    const id = randomUUID();
    const name = input.name?.trim() || `Session ${this.nextSessionNumber}`;
    this.nextSessionNumber += 1;

    const pty = this.options.ptyFactory({
      shell: this.options.shell,
      cwd: this.options.cwd,
      env: this.options.env,
      cols: input.cols ?? 80,
      rows: input.rows ?? 24
    });

    const record: SessionRecord = {
      snapshot: {
        id,
        name,
        shell: this.options.shell,
        cwd: this.options.cwd,
        status: "running",
        createdAt: this.now().toISOString(),
        lastOutputAt: null,
        exitCode: null,
        signal: null
      },
      pty,
      scrollback: "",
      outputListeners: new Set(),
      subscriptions: [],
      cwdRefreshInFlight: false,
      cwdRefreshPending: false
    };

    record.subscriptions.push(
      pty.onData((data) => this.recordOutput(id, data)),
      pty.onExit((event) => this.recordExit(id, event.exitCode, event.signal ?? null))
    );
    this.sessions.set(id, record);

    return this.copy(record.snapshot);
  }

  listSessions(): SessionSnapshot[] {
    return [...this.sessions.values()].map((record) => this.copy(record.snapshot));
  }

  getSession(id: string): SessionSnapshot | undefined {
    const record = this.sessions.get(id);
    return record ? this.copy(record.snapshot) : undefined;
  }

  getScrollback(id: string): string {
    return this.getRecord(id).scrollback;
  }

  renameSession(id: string, name: string): SessionSnapshot {
    const record = this.getRecord(id);
    const nextName = name.trim();
    if (!nextName) throw new InvalidSessionNameError();

    record.snapshot.name = nextName;
    this.emitSessionUpdate(record);
    return this.copy(record.snapshot);
  }

  removeSession(id: string): SessionSnapshot {
    const record = this.getRecord(id);
    if (record.snapshot.status === "running") throw new SessionStillRunningError();

    for (const subscription of record.subscriptions) subscription.dispose();
    this.sessions.delete(id);
    const snapshot = this.copy(record.snapshot);
    for (const listener of this.removeEventListeners) listener({ session: snapshot });
    return snapshot;
  }

  attach(id: string, listener: (data: string) => void): () => void {
    const record = this.getRecord(id);
    record.outputListeners.add(listener);
    return () => record.outputListeners.delete(listener);
  }

  onSessionOutput(listener: (event: SessionOutputEvent) => void): () => void {
    this.outputEventListeners.add(listener);
    return () => this.outputEventListeners.delete(listener);
  }

  onSessionExit(listener: (event: SessionExitEvent) => void): () => void {
    this.exitEventListeners.add(listener);
    return () => this.exitEventListeners.delete(listener);
  }

  onSessionUpdate(listener: (event: SessionUpdateEvent) => void): () => void {
    this.updateEventListeners.add(listener);
    return () => this.updateEventListeners.delete(listener);
  }

  onSessionRemove(listener: (event: SessionRemoveEvent) => void): () => void {
    this.removeEventListeners.add(listener);
    return () => this.removeEventListeners.delete(listener);
  }

  write(id: string, data: string): void {
    const record = this.getRunningRecord(id);
    record.pty.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    const record = this.getRunningRecord(id);
    record.pty.resize(cols, rows);
  }

  killSession(id: string): SessionSnapshot {
    const record = this.getRecord(id);
    if (record.snapshot.status === "running") {
      record.pty.kill();
      this.recordExit(id, record.snapshot.exitCode ?? 0, record.snapshot.signal);
    }
    return this.copy(record.snapshot);
  }

  shutdown(): void {
    for (const session of this.listSessions()) {
      if (session.status === "running") this.killSession(session.id);
    }
  }

  private recordOutput(id: string, data: string): void {
    const record = this.sessions.get(id);
    if (!record) return;

    record.scrollback = this.trimScrollback(record.scrollback + data);
    record.snapshot.lastOutputAt = this.now().toISOString();
    const snapshot = this.copy(record.snapshot);

    for (const listener of record.outputListeners) listener(data);
    for (const listener of this.outputEventListeners) listener({ session: snapshot, data });
    this.queueCwdRefresh(id);
  }

  private recordExit(id: string, exitCode: number, signal: number | null = null): void {
    const record = this.sessions.get(id);
    if (!record || record.snapshot.status === "exited") return;

    record.snapshot.status = "exited";
    record.snapshot.exitCode = exitCode;
    record.snapshot.signal = signal;
    const snapshot = this.copy(record.snapshot);

    for (const listener of this.exitEventListeners) listener({ session: snapshot });
  }

  private queueCwdRefresh(id: string): void {
    const record = this.sessions.get(id);
    if (!record || record.snapshot.status !== "running" || !record.pty.pid || !this.options.cwdResolver) return;

    if (record.cwdRefreshInFlight) {
      record.cwdRefreshPending = true;
      return;
    }

    record.cwdRefreshInFlight = true;
    void this.options
      .cwdResolver(record.pty.pid)
      .then((cwd) => {
        const current = this.sessions.get(id);
        if (!current || !cwd || cwd === current.snapshot.cwd) return;

        current.snapshot.cwd = cwd;
        this.emitSessionUpdate(current);
      })
      .finally(() => {
        const current = this.sessions.get(id);
        if (!current) return;

        current.cwdRefreshInFlight = false;
        if (current.cwdRefreshPending) {
          current.cwdRefreshPending = false;
          this.queueCwdRefresh(id);
        }
      });
  }

  private emitSessionUpdate(record: SessionRecord): void {
    const snapshot = this.copy(record.snapshot);
    for (const listener of this.updateEventListeners) listener({ session: snapshot });
  }

  private getRecord(id: string): SessionRecord {
    const record = this.sessions.get(id);
    if (!record) throw new SessionNotFoundError(id);
    return record;
  }

  private getRunningRecord(id: string): SessionRecord {
    const record = this.getRecord(id);
    if (record.snapshot.status !== "running") throw new SessionNotRunningError(id);
    return record;
  }

  private trimScrollback(scrollback: string): string {
    if (scrollback.length <= this.maxScrollbackChars) return scrollback;
    return scrollback.slice(scrollback.length - this.maxScrollbackChars);
  }

  private copy(snapshot: SessionSnapshot): SessionSnapshot {
    return { ...snapshot };
  }
}
