import { homedir } from "node:os";
import { describe, expect, test } from "vitest";
import { loadConfig } from "../../src/server/config";

describe("loadConfig", () => {
  test("starts new terminal sessions in the host user's home directory by default", () => {
    const config = loadConfig({
      ANYWHERE_AI_ADMIN_TOKEN: "secret",
      SHELL: "/bin/zsh"
    });

    expect(config.cwd).toBe(homedir());
  });
});
