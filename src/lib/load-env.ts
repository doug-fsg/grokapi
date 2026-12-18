import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

function resolveEnvPath(explicit?: string): string | null {
  const candidates = [
    explicit,
    process.env.ENV_FILE,
    process.env.GROKAPI_ROOT ? path.join(process.env.GROKAPI_ROOT, ".env") : undefined,
    path.join(process.cwd(), ".env"),
  ].filter((p): p is string => Boolean(p?.trim()));
  for (const p of candidates) {
    const abs = path.isAbsolute(p) ? p : path.resolve(p);
    if (existsSync(abs)) return abs;
  }
  return null;
}

/** Carrega .env no processo (não sobrescreve variáveis já definidas). */
export function loadEnvFile(filePath?: string) {
  const envPath = resolveEnvPath(filePath);
  if (!envPath) return;
  for (const raw of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i < 0) continue;
    const key = line.slice(0, i).trim();
    let value = line.slice(i + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}