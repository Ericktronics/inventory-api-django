import { manage } from "../support.js";

export const USERS = {
  admin: "e2e-admin",
  clerk: "e2e-clerk",
  viewer: "e2e-viewer",
};

// Tokens come from the temporary database, so the login form (throttled) is not used.
export function tokenFor(username) {
  const output = manage(["drf_create_token", username]);
  return output.match(/Generated token (\S+)/)[1];
}

// Puts a token into sessionStorage before the app loads, as a signed-in browser would have.
export async function signInAs(page, username) {
  const token = tokenFor(username);
  await page.addInitScript((value) => sessionStorage.setItem("inventory.token", value), token);
  return token;
}
