# anywhere_ai Architecture

## MVP Shape

The server runs on a trusted desktop host and exposes a browser UI plus HTTP and
WebSocket endpoints. The browser authenticates with a single admin token. Each
terminal session is backed by a PTY process on the host, so interactive programs
see a real terminal rather than a one-shot command runner.

## Components

- `src/server/env-file.ts`: loads local `.env` values before config validation.
- `src/server/config.ts`: validates runtime settings and defaults.
- `src/server/session-manager.ts`: owns PTY process lifecycle, scrollback,
  output subscriptions, resizing, writes, and termination.
- `src/server/node-pty-adapter.ts`: adapts `@lydell/node-pty` to the small
  internal `PtyProcess` interface used by the session manager.
- `src/server/app.ts`: Express HTTP API for session list, create, rename,
  terminate, and remove operations.
- `src/server/websocket.ts`: WebSocket bridge for terminal I/O and session event
  notifications.
- `src/client/App.tsx`: client state and orchestration.
- `src/client/TerminalPane.tsx`: xterm.js terminal attachment.
- `src/client/LoginScreen.tsx`, `SessionSidebar.tsx`, `WorkspaceHeader.tsx`:
  focused React view components.

## Data Flow

1. Browser calls `POST /api/sessions` with `Authorization: Bearer <token>`.
2. Server creates a PTY running the configured shell.
3. Browser connects to `/ws/sessions/:id?token=<token>`.
4. Terminal keystrokes are sent as JSON `{ "type": "input", "data": "..." }`.
5. PTY output is streamed back as JSON `{ "type": "output", "data": "..." }`.
6. A separate `/ws/events?token=<token>` socket emits inactive session updates.

## Security Boundary

This is intentionally a remote shell. Anyone with access can run commands as the
host user. The intended deployment model is:

- Restrict network access with Tailscale or an equivalent private network.
- Require `ANYWHERE_AI_ADMIN_TOKEN` for the app and WebSocket endpoints.
- Keep tokens and machine-specific settings in `.env`, which is ignored by git.
- Do not expose the server directly to the public internet.

## Platform Notes

The session manager is intended to stay platform-neutral. Shell paths, PTY
behavior, and future OS integration should be tested explicitly on macOS,
Windows, and Linux before a deployment is advertised as supported.
