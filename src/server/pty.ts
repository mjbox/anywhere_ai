export interface Disposable {
  dispose: () => void;
}

export interface PtyExitEvent {
  exitCode: number;
  signal?: number;
}

export interface PtyProcess {
  pid?: number;
  onData(handler: (data: string) => void): Disposable;
  onExit(handler: (event: PtyExitEvent) => void): Disposable;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
}

export interface PtySpawnOptions {
  shell: string;
  cwd: string;
  env: NodeJS.ProcessEnv;
  cols?: number;
  rows?: number;
}

export type PtyFactory = (options: PtySpawnOptions) => PtyProcess;
