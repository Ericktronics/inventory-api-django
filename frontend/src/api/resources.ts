import { apiFetch } from "./client.ts";
import type { QueryParams, RequestBody } from "./inventory.ts";

// Builds "?a=1&b=2" and skips empty filters so the API only gets the filters in use.
export function toQuery(params: QueryParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== undefined && value !== null) search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

// `path` is a collection path such as "/api/v1/categories/" (trailing slash included).
export function listResource<T = unknown>(path: string, params: QueryParams = {}) {
  return apiFetch<T>(`${path}${toQuery(params)}`);
}

export function createResource<T = unknown>(path: string, body: RequestBody) {
  return apiFetch<T>(path, { method: "POST", body });
}

export function updateResource<T = unknown>(path: string, id: string | number, body: RequestBody) {
  return apiFetch<T>(`${path}${id}/`, { method: "PATCH", body });
}

export function deleteResource(path: string, id: string | number) {
  return apiFetch<null>(`${path}${id}/`, { method: "DELETE" });
}
