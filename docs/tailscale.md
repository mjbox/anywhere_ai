# Tailscale Access

Use Tailscale to keep `anywhere_ai` off the public internet.

## Setup

1. Install Tailscale on the host machine.
2. Confirm the machine is visible in your tailnet.
3. Create and edit local configuration:

```bash
cp .env.example .env
```

```dotenv
ANYWHERE_AI_ADMIN_TOKEN=replace-with-a-long-random-token
ANYWHERE_AI_HOST=0.0.0.0
ANYWHERE_AI_PORT=3020
```

4. Build and start the server:

```bash
npm run build
npm start
```

5. From another approved device, open:

```text
http://<tailscale-ip-or-magicdns-name>:3020
```

## Operational Notes

- Use a long random admin token.
- Keep real tokens and machine-specific settings in `.env`.
- Keep Tailscale ACLs narrow if multiple people share the tailnet.
- Prefer running the app as a normal user, not root.
- Web terminal sessions have the same permissions as the server process.
