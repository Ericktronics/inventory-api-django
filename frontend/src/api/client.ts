import { clearToken, getToken } from "../auth/tokenStorage.ts";

export const UNAUTHORIZED_EVENT = "inventory:unauthorized";

export type FieldErrors = Record<string, unknown>;

interface ApiErrorInit {
  status: number;
  code?: string | null;
  detail: string;
  fieldErrors?: FieldErrors | null;
}

export class ApiError extends Error {
  status: number;
  code: string | null;
  detail: string;
  fieldErrors: FieldErrors | null;

  constructor({ status, code = null, detail, fieldErrors = null }: ApiErrorInit) {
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
function firstMessage(data: FieldErrors): string | null {
  for (const value of Object.values(data)) {
    if (Array.isArray(value) && typeof value[0] === "string") return value[0];
    if (typeof value === "string") return value;
  }
  return null;
}

function toApiError(response: Response, data: unknown): ApiError {
  const status = response.status;
  if (data && typeof data === "object") {
    const fields = data as FieldErrors;
    const detail = typeof fields.detail === "string" ? fields.detail : firstMessage(fields);
    if (detail !== null) {
      const code = typeof fields.code === "string" ? fields.code : null;
      const fieldErrors = typeof fields.detail === "string" ? null : fields;
      return new ApiError({ status, code, detail, fieldErrors });
    }
  }
  return new ApiError({ status, detail: response.statusText || `Request failed (${status})` });
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

/**
 * Single entry point for every API call.
 *
 * The caller names the response type; the schema types in ./schema.d.ts are the
 * source for those. credentials: "omit" keeps browser session cookies out of the
 * request, so a cross-site page cannot ride on them (no CSRF surface). Auth is
 * the token only.
 */
async function send(
  path: string,
  { method = "GET", body, signal }: ApiFetchOptions,
  accept: string,
): Promise<Response> {
  const headers: Record<string, string> = { Accept: accept };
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

  if (response.status === 401 && token) {
    clearToken();
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  return response;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const response = await send(path, options, "application/json");
  const data = response.status === 204 ? null : await readJson(response);
  if (!response.ok) throw toApiError(response, data);
  return data as T;
}

/**
 * Same auth as apiFetch, but returns the raw body as a Blob (for file downloads).
 * Error responses are still JSON and become ApiError.
 */
export async function apiFetchBlob(path: string, options: ApiFetchOptions = {}): Promise<Blob> {
  const response = await send(path, options, "text/csv");
  if (!response.ok) throw toApiError(response, await readJson(response));
  return response.blob();
}
