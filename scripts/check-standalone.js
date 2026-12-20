import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const cwd = mkdtempSync("/tmp/any27-clean-");
try {
  // Copy only distributable files. Never reuse user sessions or installed modules.
  for (const name of ["package.json", "package-lock.json", "src", "tests"]) {
    cpSync(join(root, name), join(cwd, name), { recursive: true });
  }
  const env = {
    HOME: cwd,
    PATH: [
      join(process.execPath, ".."),
      "/opt/homebrew/bin",
      "/usr/local/bin",
      "/usr/bin",
      "/bin",
      "/usr/sbin",
      "/sbin",
    ].join(":"),
    PLAYWRIGHT_BROWSERS_PATH:
      process.env.PLAYWRIGHT_BROWSERS_PATH ||
      join(process.env.HOME, "Library/Caches/ms-playwright"),
  };
  for (const args of [["ci", "--no-audit", "--no-fund"], ["test"]]) {
    execFileSync("npm", args, { cwd, env, stdio: "inherit" });
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
