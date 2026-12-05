import { expect, test } from "@playwright/test";
import { requireEnv } from "../support.ts";

// The UI login form is throttled to 5 per minute, so only these two tests use it.
test.describe("sign in and sign out", () => {
  test("signs in through the form and signs out", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Username").fill("e2e-clerk");
    await page.getByLabel("Password").fill(requireEnv("E2E_PASSWORD"));
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/items$/);
    await expect(page.getByRole("heading", { name: "Items" })).toBeVisible();
    await expect(page.getByText("e2e-clerk")).toBeVisible();

    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => sessionStorage.getItem("inventory.token"))).toBeNull();
  });

  test("rejects a wrong password", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Username").fill("e2e-clerk");
    await page.getByLabel("Password").fill(`${requireEnv("E2E_PASSWORD")}-wrong`);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("alert")).toContainText("Unable to log in");
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => sessionStorage.getItem("inventory.token"))).toBeNull();
  });
});
