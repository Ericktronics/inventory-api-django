import { vi } from "vitest";

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// Replaces fetch with `handler(path, init)`, which returns a Response. Returns the mock.
export function stubFetch(
  handler: (path: string, init?: RequestInit) => Response | Promise<Response>,
) {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => handler(path, init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export interface RecordedCall {
  path: string;
  headers: Headers;
  body: Record<string, unknown>;
}

// The first request made with `method`, with its JSON body parsed. Fails the test if absent.
export function findCall(
  fetchMock: { mock: { calls: ReadonlyArray<readonly [string, RequestInit?]> } },
  method: string,
): RecordedCall {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === method);
  if (!call) throw new Error(`no ${method} request was made`);
  const [path, init] = call;
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
  return { path, headers: new Headers(init?.headers), body };
}
