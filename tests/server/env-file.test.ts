import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { loadEnvFile } from "../../src/server/env-file";

describe("loadEnvFile", () => {
  test("loads server settings from a dotenv file without overriding existing environment values", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "anywhere-ai-env-"));
    const file = path.join(dir, ".env");
    const env: NodeJS.ProcessEnv = {
      ANYWHERE_AI_PORT: "4000"
    };

    try {
      writeFileSync(
        file,
        [
          "# anywhere_ai local settings",
          "ANYWHERE_AI_ADMIN_TOKEN=from-env-file",
          "ANYWHERE_AI_HOST=0.0.0.0",
          "ANYWHERE_AI_PORT=3020",
          'ANYWHERE_AI_SHELL="/bin/zsh"'
        ].join("\n")
      );

      loadEnvFile(file, env);

      expect(env.ANYWHERE_AI_ADMIN_TOKEN).toBe("from-env-file");
      expect(env.ANYWHERE_AI_HOST).toBe("0.0.0.0");
      expect(env.ANYWHERE_AI_PORT).toBe("4000");
      expect(env.ANYWHERE_AI_SHELL).toBe("/bin/zsh");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
