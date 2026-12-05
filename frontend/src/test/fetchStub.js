import { vi } from "vitest";

export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Replaces fetch with `handler(path, init)`, which returns a Response. Returns the mock.
export function stubFetch(handler) {
  const fetchMock = vi.fn(async (path, init) => handler(path, init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
