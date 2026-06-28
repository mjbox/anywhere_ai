# Repository Guidelines

## Project Structure & Module Organization

This repository is currently a minimal scaffold for `anywhere_ai`, described in
`README.md` as a project that connects web clients to desktop operating systems
across macOS, Windows, and Linux. At the moment, there are no dedicated source,
test, or asset directories. When adding implementation code, keep the structure
explicit and predictable:

- `src/` for application and library code.
- `tests/` for automated tests that mirror `src/` module boundaries.
- `assets/` for static files such as icons, images, or bundled fixtures.
- `docs/` for design notes, protocol details, and contributor-facing references.

## Build, Test, and Development Commands

No package manager, build system, or test runner is committed yet. Do not assume
one in automation. Add commands alongside the tooling they require, and document
them in `README.md`. Recommended examples once tooling exists:

- `npm install` or equivalent: install project dependencies.
- `npm run dev`: start the local development server or daemon.
- `npm test`: run the full automated test suite.
- `npm run lint`: run formatting and static checks.

## Coding Style & Naming Conventions

Prefer small, focused modules with clear ownership boundaries. Use descriptive
file and symbol names that identify platform-specific behavior when relevant,
for example `macos-bridge`, `windows-agent`, or `linux-adapter`. Keep formatting
rules in the project configuration for the chosen language, and avoid mixing
unrelated style changes into feature commits.

## Testing Guidelines

Add tests with each feature or bug fix once a test framework is introduced.
Place tests under `tests/`, mirroring the relevant source path. Use names that
describe behavior, such as `connects_web_client_to_desktop_session`. For
cross-platform code, include platform-specific cases or fixtures so macOS,
Windows, and Linux behavior remains explicit.

## Commit & Pull Request Guidelines

The current git history only contains an initial commit, so no repository-specific
commit convention is established yet. Use concise, imperative commit messages
such as `Add desktop bridge scaffold` or `Document client connection flow`.

Pull requests should include a short description, testing notes, linked issues
when applicable, and screenshots or logs for user-visible behavior. Call out any
platform-specific impact clearly.

## Security & Configuration Tips

Do not commit credentials, local tokens, or machine-specific configuration. Keep
example values in documented sample files, and prefer environment variables for
runtime secrets or host-specific paths.
