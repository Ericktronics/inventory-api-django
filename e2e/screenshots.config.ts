// Same servers as playwright.config.ts, but runs only screenshots.ts.
import { defineConfig } from "@playwright/test";
import base from "./playwright.config.ts";

export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: "screenshots.ts",
});
