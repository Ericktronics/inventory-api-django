// Shared by the Playwright config, the backend launcher and the tests. Playwright
// workers inherit process.env, so every process sees the values set by prepareEnv().
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const E2E_DIR = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(E2E_DIR, "..");
export const FRONTEND_DIR = resolve(REPO_ROOT, "frontend");
export const BACKEND_DIR = resolve(REPO_ROOT, "backend");
export const BACKEND_PORT = 8765;
export const FRONTEND_PORT = 5273;
export const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;
export const FRONTEND_URL = `http://127.0.0.1:${FRONTEND_PORT}`;

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function prepareEnv(): NodeJS.ProcessEnv {
  process.env.E2E_DB_DIR ||= mkdtempSync(join(tmpdir(), "inventory-e2e-"));
  // Always point at the temporary database, never at the developer's db.sqlite3.
  process.env.SQLITE_PATH = join(requireEnv("E2E_DB_DIR"), "e2e.sqlite3");
  process.env.DJANGO_SECRET_KEY ||= randomBytes(48).toString("base64url");
  process.env.DJANGO_DEBUG ||= "true";
  process.env.E2E_PASSWORD ||= randomBytes(18).toString("base64url");
  // uv would load a .env file from this variable; the e2e run must not read one.
  delete process.env.UV_ENV_FILE;
  return process.env;
}

// Runs a manage.py command against the temporary database and returns its stdout.
export function manage(args: string[]): string {
  return execFileSync("uv", ["run", "python", "manage.py", ...args], {
    cwd: BACKEND_DIR,
    env: process.env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}
