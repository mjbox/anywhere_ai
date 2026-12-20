import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { randomBytes } from "node:crypto";

const label = "local.anywhere-ai.2027";
const base = join(import.meta.dirname, "..");
const state = join(base, ".state");
const agents = join(homedir(), "Library", "LaunchAgents");
const plist = join(agents, label + ".plist");
const config = {
  Label: label,
  ProgramArguments: [
    process.execPath,
    join(base, "src", "start.js"),
    "--login-service",
  ],
  WorkingDirectory: base,
  RunAtLoad: true,
  EnvironmentVariables: {
    PATH: "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
  },
  StandardErrorPath: join(state, "login-errors.log"),
};
const xml = execFileSync(
  "/usr/bin/plutil",
  ["-convert", "xml1", "-o", "-", "-"],
  { input: JSON.stringify(config) },
);
const action = process.argv[2];
if (action === "preview") process.stdout.write(xml);
else if (action === "enable") {
  process.umask(0o077);
  mkdirSync(agents, { recursive: true });
  mkdirSync(state, { recursive: true });
  if (statSync(state).mode & 0o077)
    throw Error("Private state directory required");
  const file = join(state, "login-password");
  if (!existsSync(file))
    writeFileSync(file, randomBytes(24).toString("base64url") + "\n", {
      flag: "wx",
    });
  writeFileSync(plist, xml, { flag: "wx" });
  console.log("다음 Mac 로그인부터 시작합니다. 암호 파일", file);
} else if (action === "disable") {
  const { unlinkSync } = await import("node:fs");
  if (!readFileSync(plist).equals(xml))
    throw Error("구성이 수정돼 자동 삭제하지 않았습니다.");
  unlinkSync(plist);
  console.log(
    "다음 로그인부터 자동 시작하지 않습니다. 현재 실행과 저장 데이터는 유지합니다.",
  );
} else throw Error("preview | enable | disable");
