import type { Page } from "@playwright/test";
import { manage } from "../support.ts";

export const USERS = {
  admin: "e2e-admin",
  clerk: "e2e-clerk",
  viewer: "e2e-viewer",
};

// Tokens come from the temporary database, so the login form (throttled) is not used.
export function tokenFor(username: string): string {
  const output = manage(["drf_create_token", username]);
  const token = output.match(/Generated token (\S+)/)?.[1];
  if (!token) throw new Error(`No token generated for ${username}`);
  return token;
}

// Puts a token into sessionStorage before the app loads, as a signed-in browser would have.
export async function signInAs(page: Page, username: string): Promise<string> {
  const token = tokenFor(username);
  await page.addInitScript(
    (value: string) => sessionStorage.setItem("inventory.token", value),
    token,
  );
  return token;
}
