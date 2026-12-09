import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { findCall } from "../test/fetchStub.ts";
import type { StockMovement } from "../api/inventory.ts";
import {
  CLERK_USER,
  jsonResponse,
  makeItem,
  page,
  renderApp,
  STAFF_USER,
} from "../test/inventoryStub.tsx";

const ITEM_PATH = "/api/v1/items/1/";
const MOVEMENTS_PATH = "/api/v1/movements/";
const RECORD_PATH = "/api/v1/items/1/movements/";

function ledgerEntry(overrides: Partial<StockMovement> = {}): StockMovement {
  return {
    id: 10,
    item: 1,
    sku: "AB-1",
    kind: "receive",
    quantity_change: 5,
    balance_after: 5,
    note: "",
    supplier: null,
    supplier_name: null,
    created_by: "ada",
    created_at: "2026-01-02T10:00:00Z",
    ...overrides,
  };
}

function conflict(detail: string) {
  return jsonResponse({ code: "insufficient_stock", detail }, 409);
}

describe("ItemDetailPage", () => {
  it("shows the item and its ledger", async () => {
    renderApp("/items/1", {
      [`GET ${ITEM_PATH}`]: () => makeItem({ name: "Widget", stock: 5 }),
      [`GET ${MOVEMENTS_PATH}`]: () => page([ledgerEntry({ note: "First delivery" })]),
    });

    expect(await screen.findByRole("heading", { name: "Widget" })).toBeInTheDocument();
    expect(await screen.findByText("First delivery")).toBeInTheDocument();
  });

  it("shows the movement form and Edit link to staff who can record movements", async () => {
    renderApp("/items/1", {
      [`GET ${ITEM_PATH}`]: () => makeItem(),
      [`GET ${MOVEMENTS_PATH}`]: () => page([]),
      "GET /api/v1/suppliers/": () => page([]),
    });

    expect(await screen.findByRole("form", { name: "Record movement" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Edit" })).toBeInTheDocument();
  });

  it("hides the movement form from users without the movement permission", async () => {
    renderApp(
      "/items/1",
      {
        [`GET ${ITEM_PATH}`]: () => makeItem(),
        [`GET ${MOVEMENTS_PATH}`]: () => page([]),
      },
      CLERK_USER,
    );

    await screen.findByText("No stock movements yet.");
    expect(screen.queryByRole("form", { name: "Record movement" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("shows the server's insufficient-stock message when an issue is over-issued", async () => {
    const user = userEvent.setup();
    renderApp(
      "/items/1",
      {
        [`GET ${ITEM_PATH}`]: () => makeItem({ stock: 2 }),
        [`GET ${MOVEMENTS_PATH}`]: () => page([]),
        "GET /api/v1/suppliers/": () => page([]),
        [`POST ${RECORD_PATH}`]: () => conflict("Only 2 units in stock; cannot issue 5."),
      },
      STAFF_USER,
    );

    const form = await screen.findByRole("form", { name: "Record movement" });
    await user.selectOptions(within(form).getByLabelText("Kind"), "issue");
    await user.type(within(form).getByLabelText("Quantity"), "5");
    await user.click(within(form).getByRole("button", { name: "Record movement" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only 2 units in stock; cannot issue 5.",
    );
    expect(screen.queryByText("Movement recorded.")).not.toBeInTheDocument();
  });

  it("shows low-stock and status badges on the summary", async () => {
    renderApp(
      "/items/1",
      {
        [`GET ${ITEM_PATH}`]: () => makeItem({ is_low_stock: true, is_active: false }),
        [`GET ${MOVEMENTS_PATH}`]: () => page([]),
      },
      CLERK_USER,
    );

    const lowStock = await screen.findByText("Low stock", { selector: "dt" });
    expect(lowStock.parentElement).toHaveTextContent("Yes");
    expect(screen.getByText("Inactive")).toBeInTheDocument();
  });

  it("renders the ledger as a table with numeric columns", async () => {
    renderApp(
      "/items/1",
      {
        [`GET ${ITEM_PATH}`]: () => makeItem(),
        [`GET ${MOVEMENTS_PATH}`]: () => page([ledgerEntry({ note: "Delivery" })]),
      },
      CLERK_USER,
    );

    const table = await screen.findByRole("table");
    expect(within(table).getByRole("columnheader", { name: "Balance" })).toHaveClass("text-right");
    expect(within(table).getByRole("cell", { name: "Delivery" })).toBeInTheDocument();
  });

  it("shows field errors from the API next to the fields", async () => {
    const user = userEvent.setup();
    renderApp(
      "/items/1",
      {
        [`GET ${ITEM_PATH}`]: () => makeItem(),
        [`GET ${MOVEMENTS_PATH}`]: () => page([]),
        "GET /api/v1/suppliers/": () => page([]),
        [`POST ${RECORD_PATH}`]: () =>
          jsonResponse({ quantity: ["Adjustments cannot be zero."] }, 400),
      },
      STAFF_USER,
    );

    const form = await screen.findByRole("form", { name: "Record movement" });
    await user.selectOptions(within(form).getByLabelText("Kind"), "adjust");
    await user.type(within(form).getByLabelText("Quantity"), "0");
    await user.type(within(form).getByLabelText("Note (required)"), "recount");
    await user.click(within(form).getByRole("button", { name: "Record movement" }));

    expect(await screen.findByText("Quantity: Adjustments cannot be zero.")).toBeInTheDocument();
  });

  it("records a receive with the chosen supplier and refreshes stock and ledger", async () => {
    const user = userEvent.setup();
    let stock = 5;
    let ledgerEntries: StockMovement[] = [];
    const fetchMock = renderApp(
      "/items/1",
      {
        [`GET ${ITEM_PATH}`]: () => makeItem({ stock }),
        [`GET ${MOVEMENTS_PATH}`]: () => page(ledgerEntries),
        "GET /api/v1/suppliers/": () => page([{ id: 3, name: "Acme", is_active: true }]),
        [`POST ${RECORD_PATH}`]: ({ body }) => {
          stock = 8;
          ledgerEntries = [
            ledgerEntry({ quantity_change: 3, balance_after: 8, supplier_name: "Acme" }),
          ];
          return { ...ledgerEntries[0], received: body };
        },
      },
      STAFF_USER,
    );

    const form = await screen.findByRole("form", { name: "Record movement" });
    await within(form).findByRole("option", { name: "Acme" });
    await user.type(within(form).getByLabelText("Quantity"), "3");
    await user.selectOptions(within(form).getByLabelText("Supplier"), "3");
    await user.click(within(form).getByRole("button", { name: "Record movement" }));

    expect(await screen.findByText("Movement recorded.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("8", { selector: "dd" })).toBeInTheDocument());
    expect(within(await screen.findByRole("table")).getByText("Acme")).toBeInTheDocument();

    const post = findCall(fetchMock, "POST");
    expect(post.body).toEqual({
      kind: "receive",
      quantity: 3,
      note: "",
      supplier: 3,
    });
  });
});
