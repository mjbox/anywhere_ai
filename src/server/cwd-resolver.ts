import { execFile } from "node:child_process";
import { readlink } from "node:fs/promises";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type CwdResolver = (pid: number) => Promise<string | undefined>;

export function createCwdResolver(platform: NodeJS.Platform = process.platform): CwdResolver | undefined {
  if (platform === "linux") return resolveLinuxCwd;
  if (platform === "darwin") return resolveDarwinCwd;
  return undefined;
}

async function resolveLinuxCwd(pid: number): Promise<string | undefined> {
  try {
    return await readlink(`/proc/${pid}/cwd`);
  } catch {
    return undefined;
  }
}

async function resolveDarwinCwd(pid: number): Promise<string | undefined> {
  try {
    const { stdout } = await execFileAsync("lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"], {
      timeout: 1000,
      maxBuffer: 16 * 1024
    });
    return stdout
      .split("\n")
      .find((line) => line.startsWith("n"))
      ?.slice(1);
  } catch {
    return undefined;
  }
}
