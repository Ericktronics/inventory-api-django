import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";
import {
  BACKEND_URL,
  E2E_DIR,
  FRONTEND_DIR,
  FRONTEND_PORT,
  FRONTEND_URL,
  prepareEnv,
} from "./support.js";

prepareEnv();

if (!existsSync(join(FRONTEND_DIR, "node_modules"))) {
  execSync("npm ci", { cwd: FRONTEND_DIR, stdio: "inherit" });
}

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  globalTeardown: "./global-teardown.js",
  use: {
    baseURL: FRONTEND_URL,
    headless: true,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
  webServer: [
    {
      command: "node start-backend.mjs",
      cwd: E2E_DIR,
      url: `${BACKEND_URL}/admin/login/`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${FRONTEND_PORT} --strictPort`,
      cwd: FRONTEND_DIR,
      url: `${FRONTEND_URL}/login`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { ...process.env, VITE_API_TARGET: BACKEND_URL },
    },
  ],
});
