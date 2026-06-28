import { spawn } from "@lydell/node-pty";
import type { PtyFactory } from "./pty.js";

export function createNodePtyFactory(): PtyFactory {
  return ({ shell, cwd, env, cols = 80, rows = 24 }) => {
    const pty = spawn(shell, [], {
      name: "xterm-256color",
      cols,
      rows,
      cwd,
      env: { ...process.env, ...env, TERM: env.TERM ?? "xterm-256color" }
    });

    return {
      pid: pty.pid,
      onData: (handler) => pty.onData(handler),
      onExit: (handler) =>
        pty.onExit((event) =>
          handler({
            exitCode: event.exitCode,
            signal: typeof event.signal === "number" ? event.signal : undefined
          })
        ),
      write: (data) => pty.write(data),
      resize: (colsToSet, rowsToSet) => pty.resize(colsToSet, rowsToSet),
      kill: () => pty.kill()
    };
  };
}
