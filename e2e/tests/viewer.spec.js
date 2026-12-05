import { expect, test } from "@playwright/test";
import { USERS, signInAs, tokenFor } from "./helpers.js";

test.describe("viewer", () => {
  test("sees no edit or record controls on an item", async ({ page }) => {
    await signInAs(page, USERS.viewer);
    await page.goto("/items");
    await page.getByRole("link", { name: "EL-KB-01" }).click();

    await expect(page.getByRole("heading", { name: "Mechanical keyboard" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
    await expect(page.getByLabel("Kind")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Record movement" })).toHaveCount(0);
  });

  test("gets 403 from the API when recording a movement", async ({ request }) => {
    const headers = { Authorization: `Token ${tokenFor(USERS.viewer)}` };
    const items = await request.get("/api/v1/items/", { headers });
    expect(items.ok()).toBe(true);
    const keyboard = (await items.json()).results.find((item) => item.sku === "EL-KB-01");

    const response = await request.post(`/api/v1/items/${keyboard.id}/movements/`, {
      headers,
      data: { kind: "issue", quantity: 1, note: "viewer attempt" },
    });
    expect(response.status()).toBe(403);
  });
});
