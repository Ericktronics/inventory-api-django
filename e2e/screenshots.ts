// Saves every route at 1280px and 375px width into e2e/screenshots/ (gitignored).
// Run with `npm run screenshots`; it is not part of `npm test`.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import { E2E_DIR } from "./support.ts";
import { signInAs, USERS } from "./tests/helpers.ts";

const OUT_DIR = join(E2E_DIR, "screenshots");
const VIEWPORTS = [
  { name: "1280", width: 1280, height: 800 },
  { name: "375", width: 375, height: 800 },
];

test("screenshots of every route", async ({ page, request, browser }) => {
  mkdirSync(OUT_DIR, { recursive: true });
  const token = await signInAs(page, USERS.admin);
  const response = await request.get("/api/v1/items/?page_size=1", {
    headers: { Authorization: `Token ${token}` },
  });
  const body: { results?: { id: number }[] } = await response.json();
  const firstId = body.results?.[0]?.id ?? 1;

  const routes: [string, string][] = [
    ["items", "/items"],
    ["items-new", "/items/new"],
    ["item-detail", `/items/${firstId}`],
    ["item-edit", `/items/${firstId}/edit`],
    ["low-stock", "/low-stock"],
    ["categories", "/categories"],
    ["suppliers", "/suppliers"],
  ];

  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const [name, path] of routes) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.screenshot({
        path: join(OUT_DIR, `${name}-${viewport.name}.png`),
        fullPage: true,
      });
    }
    // Login page: a fresh context has no token.
    const context = await browser.newContext({ viewport });
    const anonymous = await context.newPage();
    await anonymous.goto("/login");
    await anonymous.waitForLoadState("networkidle");
    await anonymous.screenshot({
      path: join(OUT_DIR, `login-${viewport.name}.png`),
      fullPage: true,
    });
    await context.close();
  }
});
