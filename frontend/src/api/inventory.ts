import { apiFetch, apiFetchBlob } from "./client.ts";
import type { components } from "./schema.d.ts";

type Schemas = components["schemas"];
export type Item = Schemas["Item"];
export type Category = Schemas["Category"];
export type Supplier = Schemas["Supplier"];
export type StockMovement = Schemas["StockMovement"];
export type ItemPage = Schemas["PaginatedItemList"];
export type MovementPage = Schemas["PaginatedStockMovementList"];

export type QueryParams = Record<string, string | number | boolean | null | undefined>;
export type RequestBody = Record<string, unknown>;

// Drop empty values so the query string only carries filters that were set.
function withQuery(path: string, params: QueryParams = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

export const listItems = (params?: QueryParams) =>
  apiFetch<ItemPage>(withQuery("/api/v1/items/", params));
export const getItem = (id: string | number) => apiFetch<Item>(`/api/v1/items/${id}/`);
export const createItem = (body: RequestBody) =>
  apiFetch<Item>("/api/v1/items/", { method: "POST", body });
export const updateItem = (id: string | number, body: RequestBody) =>
  apiFetch<Item>(`/api/v1/items/${id}/`, { method: "PATCH", body });
export const listLowStock = (params?: QueryParams) =>
  apiFetch<ItemPage>(withQuery("/api/v1/items/low-stock/", params));
export const listMovements = (params?: QueryParams) =>
  apiFetch<MovementPage>(withQuery("/api/v1/movements/", params));
export const recordMovement = (id: string | number, body: RequestBody) =>
  apiFetch<StockMovement>(`/api/v1/items/${id}/movements/`, { method: "POST", body });

// Fetches the CSV through the authenticated client (the token is not a cookie, so a plain
// link cannot send it), then saves it with a temporary object URL.
export async function downloadItemsCsv(filters: QueryParams = {}, filename = "items.csv") {
  const blob = await apiFetchBlob(withQuery("/api/v1/items/export/", filters));
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface Page<T> {
  results: T[];
  next?: string | null;
}

// The API caps page_size at 100, so a single request would silently drop the rest.
// Walk every page and return the same {results} shape as one page.
async function listEveryPage<T>(path: string, params: QueryParams = {}): Promise<{ results: T[] }> {
  const results: T[] = [];
  for (let page = 1; ; page += 1) {
    const data = await apiFetch<Page<T>>(withQuery(path, { ...params, page_size: 100, page }));
    results.push(...data.results);
    if (!data.next) return { results };
  }
}

export const listCategories = () => listEveryPage<Category>("/api/v1/categories/");
export const listActiveSuppliers = () =>
  listEveryPage<Supplier>("/api/v1/suppliers/", { is_active: true });
