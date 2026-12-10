import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, setToken } from "../auth/tokenStorage.ts";
import { stubFetch } from "../test/fetchStub.ts";
import { ApiError } from "./client.ts";
import { downloadItemsCsv } from "./inventory.ts";

function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe("downloadItemsCsv", () => {
  const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:items");
  const revokeObjectURL = vi.fn();
  let clicked: HTMLAnchorElement[];

  beforeEach(() => {
    setToken("test-token");
    clicked = [];
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });
  });

  afterEach(() => {
    clearToken();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
  });

  it("fetches the export with the filters and token, then saves it as items.csv", async () => {
    const fetchMock = stubFetch(
      () =>
        new Response("id,sku\n1,AB-1\n", {
          status: 200,
          headers: { "Content-Type": "text/csv" },
        }),
    );

    await downloadItemsCsv({ search: "widget", is_active: "true", page: undefined });

    const [path, init] = fetchMock.mock.calls[0] ?? [];
    expect(path).toBe("/api/v1/items/export/?search=widget&is_active=true");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Token test-token");

    const blob = createObjectURL.mock.calls[0]?.[0];
    if (!blob) throw new Error("expected a blob to be saved");
    expect(await readText(blob)).toBe("id,sku\n1,AB-1\n");

    expect(clicked).toHaveLength(1);
    expect(clicked[0]?.download).toBe("items.csv");
    expect(clicked[0]?.href).toBe("blob:items");
    expect(clicked[0]?.isConnected).toBe(false);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:items");
  });

  it("rejects with the API error and downloads nothing when the export fails", async () => {
    stubFetch(
      () =>
        new Response(JSON.stringify({ detail: "Export is down." }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
    );

    await expect(downloadItemsCsv({})).rejects.toMatchObject({
      name: "ApiError",
      detail: "Export is down.",
    });
    await expect(downloadItemsCsv({})).rejects.toBeInstanceOf(ApiError);
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(clicked).toHaveLength(0);
  });
});
