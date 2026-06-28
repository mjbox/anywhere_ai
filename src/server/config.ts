import { homedir } from "node:os";

export interface ServerConfig {
  adminToken: string;
  host: string;
  port: number;
  shell: string;
  cwd: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const adminToken = env.ANYWHERE_AI_ADMIN_TOKEN;
  if (!adminToken) {
    throw new Error("ANYWHERE_AI_ADMIN_TOKEN is required");
  }

  return {
    adminToken,
    host: env.ANYWHERE_AI_HOST ?? "127.0.0.1",
    port: readPort(env.ANYWHERE_AI_PORT),
    shell: env.ANYWHERE_AI_SHELL ?? env.SHELL ?? "/bin/zsh",
    cwd: homedir()
  };
}

function readPort(value: string | undefined): number {
  if (!value) return 3020;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65_535) {
    throw new Error(`Invalid ANYWHERE_AI_PORT: ${value}`);
  }
  return parsed;
}
