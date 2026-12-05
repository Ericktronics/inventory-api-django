import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeItem, page, renderApp } from "../test/inventoryStub.tsx";

const LOW_STOCK_PATH = "/api/v1/items/low-stock/";

describe("LowStockPage", () => {
  it("lists items at or below their reorder level", async () => {
    renderApp("/low-stock", {
      [`GET ${LOW_STOCK_PATH}`]: () =>
        page([makeItem({ sku: "CD-2", name: "Gadget", stock: 1, is_low_stock: true })]),
    });

    expect(await screen.findByText("CD-2")).toBeInTheDocument();
    expect(screen.getByText("Low stock", { selector: "span" })).toBeInTheDocument();
  });

  it("shows an empty state when nothing is low", async () => {
    renderApp("/low-stock", { [`GET ${LOW_STOCK_PATH}`]: () => page([]) });
    expect(await screen.findByText("Nothing is low on stock.")).toBeInTheDocument();
  });

  it("shows the API error when the list cannot load", async () => {
    renderApp("/low-stock", {
      [`GET ${LOW_STOCK_PATH}`]: () =>
        new Response(JSON.stringify({ detail: "Server is busy." }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Server is busy.");
  });
});
