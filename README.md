# anywhere_ai

`anywhere_ai` is a web-accessible PTY terminal server for a trusted desktop or
home server. It lets an approved browser client connect to the host machine,
create multiple independent shell sessions, switch between them, and run
interactive CLI tools such as `codex`, `claude`, `ssh`, editors, and shell
scripts.

## Features

- Real PTY-backed terminal sessions through `@lydell/node-pty`.
- Browser terminal UI powered by React and xterm.js.
- Multiple independent sessions that keep running while the browser disconnects.
- Session create, switch, rename, refresh, terminate, and remove controls.
- Configurable keyboard shortcuts and browser voice input.
- Unread indicators and optional browser notifications for inactive session
  output.
- Single admin token authentication for HTTP APIs and WebSocket connections.

## Requirements

- Node.js 20 or newer.
- A local shell such as `/bin/zsh`, `bash`, or `pwsh`.
- Optional: `codex`, `claude`, or other AI CLIs installed and logged in on the
  host machine.
- New terminal sessions start in the host user's home directory (`~`).

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env` before starting the server. Set `ANYWHERE_AI_ADMIN_TOKEN` to a long
random token and adjust host, port, or shell settings as needed. `.env` is
ignored by git and must not be committed.

Start development mode:

```bash
npm run dev
```

Open the Vite URL printed by the dev server, then enter the admin token.

Build and run the production server:

```bash
npm run build
npm start
```

By default the server listens on `127.0.0.1:3020`.

## Configuration

Runtime settings are loaded from `.env` before the server reads
`process.env`. Existing environment variables take precedence over values in
`.env`.

- `ANYWHERE_AI_ADMIN_TOKEN`: required admin token for the app, APIs, and
  WebSockets.
- `ANYWHERE_AI_HOST`: listen host, default `127.0.0.1`.
- `ANYWHERE_AI_PORT`: listen port, default `3020`.
- `ANYWHERE_AI_SHELL`: shell path, default `$SHELL` or `/bin/zsh`.

For private remote access through Tailscale or another trusted network, bind the
server to all host interfaces:

```dotenv
ANYWHERE_AI_HOST=0.0.0.0
```

Then connect through the private network address or DNS name. Do not expose this
service directly to the public internet.

## Development Commands

- `npm run dev`: run Vite and the PTY server in development mode.
- `npm test`: run automated tests.
- `npm run lint`: run TypeScript checks.
- `npm run build`: build the server and client.
- `npm start`: run the built server.

## AI CLI Login Model

This app does not store OpenAI, Claude, or browser session credentials. It uses
the host machine exactly like a local terminal. Install and log in to tools such
as `codex` or `claude` on the host, then run them inside a web terminal session.
If a CLI needs environment variables, keep the real values in `.env`.

## Session Lifetime

Sessions stay alive while the server process is running. If the server restarts,
existing PTY sessions are gone. A future version can add `tmux`-based recovery.
