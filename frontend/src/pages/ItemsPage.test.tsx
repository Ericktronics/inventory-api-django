import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { downloadItemsCsv } from "../api/inventory.ts";
import { rowOf } from "../test/dom.ts";
import { CLERK_USER, makeItem, page, renderApp, STAFF_USER } from "../test/inventoryStub.tsx";

vi.mock("../api/inventory.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/inventory.ts")>();
  return { ...actual, downloadItemsCsv: vi.fn(async () => undefined) };
});

const ITEMS_PATH = "/api/v1/items/";

describe("ItemsPage", () => {
  it("lists items and marks the low-stock ones", async () => {
    renderApp("/items", {
      [`GET ${ITEMS_PATH}`]: () =>
        page([
          makeItem({ id: 1, sku: "AB-1", name: "Widget" }),
          makeItem({ id: 2, sku: "CD-2", name: "Gadget", stock: 1, is_low_stock: true }),
        ]),
    });

    const table = await screen.findByRole("table");
    const gadgetRow = rowOf(within(table).getByText("CD-2"));
    expect(within(gadgetRow).getByText("Low stock")).toBeInTheDocument();
    const widgetRow = rowOf(within(table).getByText("AB-1"));
    expect(within(widgetRow).queryByText("Low stock")).not.toBeInTheDocument();
  });

  it("shows the New item link only to staff", async () => {
    renderApp("/items", { [`GET ${ITEMS_PATH}`]: () => page([]) }, STAFF_USER);
    expect(await screen.findByRole("link", { name: "New item" })).toBeInTheDocument();
  });

  it("hides the New item link from non-staff users", async () => {
    renderApp("/items", { [`GET ${ITEMS_PATH}`]: () => page([]) }, CLERK_USER);
    await screen.findByText("No items match these filters.");
    expect(screen.queryByRole("link", { name: "New item" })).not.toBeInTheDocument();
  });

  it("shows an empty state when no items match", async () => {
    renderApp("/items", { [`GET ${ITEMS_PATH}`]: () => page([]) });
    expect(await screen.findByText("No items match these filters.")).toBeInTheDocument();
  });

  it("shows the API error when the list cannot load", async () => {
    renderApp("/items", {
      [`GET ${ITEMS_PATH}`]: () =>
        new Response(JSON.stringify({ detail: "Server is busy." }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Server is busy.");
  });

  it("sends the chosen filters and sort to the API and keeps them in the URL", async () => {
    const user = userEvent.setup();
    const fetchMock = renderApp("/items", {
      [`GET ${ITEMS_PATH}`]: () => page([]),
    });
    await screen.findByText("No items match these filters.");

    await user.type(screen.getByLabelText("Search"), "widget");
    await user.selectOptions(screen.getByLabelText("Status"), "false");
    await user.type(screen.getByLabelText("Min price"), "5");
    await user.selectOptions(screen.getByLabelText("Sort by"), "-stock");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map(([path]) => path);
      expect(urls).toContain(
        `${ITEMS_PATH}?search=widget&is_active=false&min_price=5&ordering=-stock`,
      );
    });
  });

  it("downloads the CSV with the filters from the URL", async () => {
    const user = userEvent.setup();
    vi.mocked(downloadItemsCsv).mockClear();
    renderApp("/items?search=widget&is_active=true", {
      [`GET ${ITEMS_PATH}`]: () => page([]),
    });
    await screen.findByText("No items match these filters.");

    await user.click(screen.getByRole("button", { name: "Download CSV" }));

    expect(downloadItemsCsv).toHaveBeenCalledWith({ search: "widget", is_active: "true" });
  });

  it("shows an error when the CSV download fails", async () => {
    const user = userEvent.setup();
    vi.mocked(downloadItemsCsv).mockRejectedValueOnce(new Error("Export unavailable."));
    renderApp("/items", { [`GET ${ITEMS_PATH}`]: () => page([]) });
    await screen.findByText("No items match these filters.");

    await user.click(screen.getByRole("button", { name: "Download CSV" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Export unavailable.");
    expect(screen.getByRole("button", { name: "Download CSV" })).toBeEnabled();
  });

  it("disables the download button while the CSV is in flight", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => {};
    vi.mocked(downloadItemsCsv).mockImplementationOnce(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    renderApp("/items", { [`GET ${ITEMS_PATH}`]: () => page([]) });
    await screen.findByText("No items match these filters.");

    await user.click(screen.getByRole("button", { name: "Download CSV" }));

    const busy = await screen.findByRole("button", { name: "Downloading…" });
    expect(busy).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.getByRole("button", { name: "Download CSV" })).toBeEnabled());
  });
});
