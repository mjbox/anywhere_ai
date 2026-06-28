import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function loadEnvFile(filePath = path.resolve(process.cwd(), ".env"), env: NodeJS.ProcessEnv = process.env): string[] {
  if (!existsSync(filePath)) return [];

  const loaded: string[] = [];
  const content = readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const entry = parseEnvLine(line);
    if (!entry || env[entry.name] !== undefined) continue;
    env[entry.name] = entry.value;
    loaded.push(entry.name);
  }

  return loaded;
}

function parseEnvLine(line: string): { name: string; value: string } | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;

  const normalized = trimmed.startsWith("export ") ? trimmed.slice("export ".length).trimStart() : trimmed;
  const separatorIndex = normalized.indexOf("=");
  if (separatorIndex <= 0) return null;

  const name = normalized.slice(0, separatorIndex).trim();
  if (!ENV_NAME_PATTERN.test(name)) return null;

  const rawValue = normalized.slice(separatorIndex + 1).trim();
  return { name, value: readEnvValue(rawValue) };
}

function readEnvValue(rawValue: string): string {
  if (rawValue.startsWith('"')) return readQuotedValue(rawValue, '"');
  if (rawValue.startsWith("'")) return readQuotedValue(rawValue, "'");
  return stripInlineComment(rawValue).trim();
}

function readQuotedValue(rawValue: string, quote: '"' | "'"): string {
  const closingIndex = rawValue.indexOf(quote, 1);
  const value = closingIndex >= 0 ? rawValue.slice(1, closingIndex) : rawValue.slice(1);
  return quote === '"' ? value.replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\t/g, "\t").replace(/\\"/g, '"') : value;
}

function stripInlineComment(value: string): string {
  const commentIndex = value.search(/\s#/);
  return commentIndex >= 0 ? value.slice(0, commentIndex) : value;
}
