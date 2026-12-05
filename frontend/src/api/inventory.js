import { apiFetch } from "./client.js";

// Drop empty values so the query string only carries filters that were set.
function withQuery(path, params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

export const listItems = (params) => apiFetch(withQuery("/api/v1/items/", params));
export const getItem = (id) => apiFetch(`/api/v1/items/${id}/`);
export const createItem = (body) => apiFetch("/api/v1/items/", { method: "POST", body });
export const updateItem = (id, body) =>
  apiFetch(`/api/v1/items/${id}/`, { method: "PATCH", body });
export const listLowStock = (params) => apiFetch(withQuery("/api/v1/items/low-stock/", params));
export const listMovements = (params) => apiFetch(withQuery("/api/v1/movements/", params));
export const recordMovement = (id, body) =>
  apiFetch(`/api/v1/items/${id}/movements/`, { method: "POST", body });
// The API caps page_size at 100, so a single request would silently drop the rest.
// Walk every page and return the same {results} shape as one page.
async function listEveryPage(path, params = {}) {
  const results = [];
  for (let page = 1; ; page += 1) {
    const data = await apiFetch(withQuery(path, { ...params, page_size: 100, page }));
    results.push(...data.results);
    if (!data.next) return { results };
  }
}

export const listCategories = () => listEveryPage("/api/v1/categories/");
export const listActiveSuppliers = () => listEveryPage("/api/v1/suppliers/", { is_active: true });
