import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { setToken, getToken } from "../auth/tokenStorage.ts";
import { ApiError, apiFetch, UNAUTHORIZED_EVENT } from "./client.ts";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function stubFetch(response: Response) {
  const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(
    async () => response,
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

type FetchMock = ReturnType<typeof stubFetch>;

// The request init of call `index`, with headers narrowed to the plain object apiFetch sends.
function sentRequest(fetchMock: FetchMock, index = 0) {
  const call = fetchMock.mock.calls[index];
  if (!call || !call[1]) throw new Error("expected a fetch call with init");
  const init = call[1];
  return { path: call[0], init, headers: (init.headers ?? {}) as Record<string, string> };
}

async function captureError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("expected the request to fail");
}

describe("apiFetch request", () => {
  it("omits browser credentials and sends no Authorization header without a token", async () => {
    const fetchMock = stubFetch(jsonResponse({ ok: true }));

    await apiFetch("/api/v1/items/");

    const { path, init, headers } = sentRequest(fetchMock);
    expect(path).toBe("/api/v1/items/");
    expect(init.credentials).toBe("omit");
    expect(headers.Authorization).toBeUndefined();
  });

  it("sends the stored token as a DRF Token header", async () => {
    setToken("abc123");
    const fetchMock = stubFetch(jsonResponse({ ok: true }));

    await apiFetch("/api/v1/auth/me/");

    expect(sentRequest(fetchMock).headers.Authorization).toBe("Token abc123");
  });

  it("sends a JSON body with a content type for POST", async () => {
    const fetchMock = stubFetch(jsonResponse({ token: "t" }));

    await apiFetch("/api/v1/auth/token/", { method: "POST", body: { username: "a" } });

    const { init, headers } = sentRequest(fetchMock);
    expect(init.method).toBe("POST");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(String(init.body))).toEqual({ username: "a" });
  });

  it("returns parsed JSON on success", async () => {
    stubFetch(jsonResponse({ username: "ada", is_staff: false }));

    await expect(apiFetch("/api/v1/auth/me/")).resolves.toEqual({
      username: "ada",
      is_staff: false,
    });
  });

  it("returns null for 204 responses", async () => {
    stubFetch(new Response(null, { status: 204 }));

    await expect(apiFetch("/api/v1/auth/logout/", { method: "POST" })).resolves.toBeNull();
  });
});

describe("apiFetch errors", () => {
  it("reads code and detail from a {code, detail} body", async () => {
    stubFetch(jsonResponse({ code: "stock_conflict", detail: "Not enough stock." }, 409));

    const error = await captureError(apiFetch("/api/v1/items/1/"));

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(409);
    expect(error.code).toBe("stock_conflict");
    expect(error.detail).toBe("Not enough stock.");
    expect(error.message).toBe("Not enough stock.");
    expect(error.fieldErrors).toBeNull();
  });

  it("keeps DRF field errors and uses the first message as detail", async () => {
    stubFetch(jsonResponse({ sku: ["This field is required."], price: ["Too low."] }, 400));

    const error = await captureError(apiFetch("/api/v1/items/", { method: "POST", body: {} }));

    expect(error.status).toBe(400);
    expect(error.code).toBeNull();
    expect(error.detail).toBe("This field is required.");
    expect(error.fieldErrors).toEqual({
      sku: ["This field is required."],
      price: ["Too low."],
    });
  });

  it("reports DRF throttling (429) with its detail and no field errors", async () => {
    stubFetch(
      jsonResponse({ detail: "Request was throttled. Expected available in 60 seconds." }, 429),
    );

    const error = await captureError(apiFetch("/api/v1/auth/token/", { method: "POST", body: {} }));

    expect(error.status).toBe(429);
    expect(error.detail).toMatch(/throttled/);
    expect(error.fieldErrors).toBeNull();
  });

  it("falls back to the status text when the body is not JSON", async () => {
    stubFetch(new Response("<html>Bad gateway</html>", { status: 502, statusText: "Bad Gateway" }));

    const error = await captureError(apiFetch("/api/v1/items/"));

    expect(error.status).toBe(502);
    expect(error.detail).toBe("Bad Gateway");
  });

  it("uses a generic detail when there is no status text", async () => {
    stubFetch(new Response("", { status: 500, statusText: "" }));

    const error = await captureError(apiFetch("/api/v1/items/"));

    expect(error.detail).toBe("Request failed (500)");
  });
});

describe("apiFetch 401 handling", () => {
  let listener: Mock<(event: Event) => void>;

  beforeEach(() => {
    listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);
  });

  afterEach(() => {
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
  });

  it("clears the token and signals the app when an authenticated call gets 401", async () => {
    setToken("expired");
    stubFetch(jsonResponse({ detail: "Invalid token." }, 401));

    const error = await captureError(apiFetch("/api/v1/items/"));

    expect(error.status).toBe(401);
    expect(getToken()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not signal when an anonymous call gets 401 (for example a failed login)", async () => {
    stubFetch(jsonResponse({ detail: "Authentication credentials were not provided." }, 401));

    await captureError(apiFetch("/api/v1/auth/me/"));

    expect(listener).not.toHaveBeenCalled();
  });
});
