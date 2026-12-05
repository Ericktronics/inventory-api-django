import { vi } from "vitest";

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Replaces fetch with `handler(path, init)`, which returns a Response. Returns the mock.
export function stubFetch(handler: (path: string, init?: RequestInit) => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => handler(path, init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
