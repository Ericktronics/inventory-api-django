import { apiFetch } from "./client.js";

// Builds "?a=1&b=2" and skips empty filters so the API only gets the filters in use.
export function toQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== "" && value !== undefined && value !== null) search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

// `path` is a collection path such as "/api/v1/categories/" (trailing slash included).
export function listResource(path, params = {}) {
  return apiFetch(`${path}${toQuery(params)}`);
}

export function createResource(path, body) {
  return apiFetch(path, { method: "POST", body });
}

export function updateResource(path, id, body) {
  return apiFetch(`${path}${id}/`, { method: "PATCH", body });
}

export function deleteResource(path, id) {
  return apiFetch(`${path}${id}/`, { method: "DELETE" });
}
