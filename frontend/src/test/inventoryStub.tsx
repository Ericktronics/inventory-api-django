import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { setToken } from "../auth/tokenStorage.ts";
import App from "../App.tsx";
import type { CurrentUser } from "../auth/AuthContext.tsx";
import type { Item } from "../api/inventory.ts";

interface RouteRequest {
  params: URLSearchParams;
  body: Record<string, unknown>;
}
type Routes = Record<string, (request: RouteRequest) => unknown>;

export const STAFF_USER: CurrentUser = {
  username: "ada",
  is_staff: true,
  can_record_movement: true,
};
export const CLERK_USER: CurrentUser = {
  username: "grace",
  is_staff: false,
  can_record_movement: false,
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// A DRF page of results, shaped like {count, next, previous, results}.
export function page<T>(results: T[]) {
  return { count: results.length, next: null, previous: null, results };
}

export function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: 1,
    sku: "AB-1",
    name: "Widget",
    description: "",
    category: 1,
    category_name: "Tools",
    price: "9.99",
    stock: 5,
    reorder_level: 3,
    is_low_stock: false,
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

/**
 * Replace fetch with a router keyed by "METHOD /path". A handler receives
 * {params, body} and returns a JSON body or a Response. Unknown calls fail the test.
 */
export function stubApi(routes: Routes) {
  const fetchMock = vi.fn(async (path: string, init: RequestInit = {}) => {
    const url = new URL(path, "http://localhost");
    const key = `${init.method ?? "GET"} ${url.pathname}`;
    const handler = routes[key];
    if (!handler) throw new Error(`unexpected request: ${key}`);
    const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
    const result = await handler({ params: url.searchParams, body });
    return result instanceof Response ? result : jsonResponse(result);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// Renders the whole app, signed in, at `path`. Routes are merged with the auth endpoint.
export function renderApp(path: string, routes: Routes = {}, user: CurrentUser = STAFF_USER) {
  setToken("test-token");
  const fetchMock = stubApi({
    "GET /api/v1/auth/me/": () => user,
    "GET /api/v1/categories/": () => page([{ id: 1, name: "Tools" }]),
    ...routes,
  });
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  return fetchMock;
}
