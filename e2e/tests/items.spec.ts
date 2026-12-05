import { expect, test, type Page } from "@playwright/test";
import { USERS, signInAs } from "./helpers.ts";

const stockOf = (page: Page) => page.locator('dt:text-is("Stock") + dd');

test.describe("stock clerk", () => {
  test.beforeEach(async ({ page }) => {
    await signInAs(page, USERS.clerk);
  });

  test("browses and searches items", async ({ page }) => {
    await page.goto("/items");
    await expect(page.getByRole("link", { name: "EL-KB-01" })).toBeVisible();
    await expect(page.getByRole("link", { name: "ST-NB-A5" })).toBeVisible();

    await page.getByLabel("Search").fill("mouse");
    await page.getByRole("button", { name: "Apply" }).click();

    await expect(page.getByRole("link", { name: "EL-MS-01" })).toBeVisible();
    await expect(page.getByRole("link", { name: "EL-KB-01" })).toHaveCount(0);
  });

  test("records a movement and sees stock change", async ({ page }) => {
    await page.goto("/items");
    await page.getByRole("link", { name: "EL-KB-01" }).click();
    await expect(stockOf(page)).toHaveText("25");

    await page.getByLabel("Kind").selectOption("issue");
    await page.getByLabel("Quantity").fill("3");
    await page.getByLabel("Note").fill("E2E pick");
    await page.getByRole("button", { name: "Record movement" }).click();

    await expect(page.getByRole("status").filter({ hasText: "Movement recorded." })).toBeVisible();
    await expect(stockOf(page)).toHaveText("22");
  });

  test("rejects an issue larger than the stock on hand", async ({ page }) => {
    await page.goto("/items");
    await page.getByRole("link", { name: "EL-MS-01" }).click();
    await expect(stockOf(page)).toHaveText("4");

    await page.getByLabel("Kind").selectOption("issue");
    await page.getByLabel("Quantity").fill("10");
    await page.getByLabel("Note").fill("E2E over-issue");
    await page.getByRole("button", { name: "Record movement" }).click();

    await expect(page.getByRole("alert")).toContainText(
      "EL-MS-01 has 4 unit(s); cannot remove 10.",
    );
    await expect(stockOf(page)).toHaveText("4");
  });
});
