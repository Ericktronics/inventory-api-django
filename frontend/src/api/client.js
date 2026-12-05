import { clearToken, getToken } from "../auth/tokenStorage.js";

export const UNAUTHORIZED_EVENT = "inventory:unauthorized";

export class ApiError extends Error {
  constructor({ status, code = null, detail, fieldErrors = null }) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.fieldErrors = fieldErrors;
  }
}

// DRF field errors look like {"sku": ["This field is required."]}.
// Use the first message so the caller always gets a readable string.
function firstMessage(data) {
  for (const value of Object.values(data)) {
    if (Array.isArray(value) && typeof value[0] === "string") return value[0];
    if (typeof value === "string") return value;
  }
  return null;
}

function toApiError(response, data) {
  const status = response.status;
  if (data && typeof data === "object") {
    const detail = typeof data.detail === "string" ? data.detail : firstMessage(data);
    if (detail !== null) {
      const code = typeof data.code === "string" ? data.code : null;
      const fieldErrors = typeof data.detail === "string" ? null : data;
      return new ApiError({ status, code, detail, fieldErrors });
    }
  }
  return new ApiError({ status, detail: response.statusText || `Request failed (${status})` });
}

async function readJson(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Single entry point for every API call.
 *
 * credentials: "omit" keeps browser session cookies out of the request, so a
 * cross-site page cannot ride on them (no CSRF surface). Auth is the token only.
 */
export async function apiFetch(path, { method = "GET", body, signal } = {}) {
  const headers = { Accept: "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Token ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(path, {
    method,
    headers,
    credentials: "omit",
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });

  const data = response.status === 204 ? null : await readJson(response);

  if (response.status === 401 && token) {
    clearToken();
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  if (!response.ok) throw toApiError(response, data);
  return data;
}
