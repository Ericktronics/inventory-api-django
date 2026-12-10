import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { findCall } from "../test/fetchStub.ts";
import type { Item } from "../api/inventory.ts";
import { CLERK_USER, jsonResponse, makeItem, page, renderApp } from "../test/inventoryStub.tsx";

const ITEMS_PATH = "/api/v1/items/";
const ITEM_PATH = "/api/v1/items/1/";
const ITEM_7_PATH = "/api/v1/items/7/";

function validationError(fields: Record<string, string[]>) {
  return jsonResponse(fields, 400);
}

// Detail page routes, needed after a successful save navigates to the item.
function detailRoutes(item: Item) {
  return {
    [`GET ${ITEM_7_PATH}`]: () => item,
    "GET /api/v1/movements/": () => page([]),
    "GET /api/v1/suppliers/": () => page([]),
  };
}

describe("ItemNewPage", () => {
  it("creates an item and opens its detail page", async () => {
    const user = userEvent.setup();
    const fetchMock = renderApp("/items/new", {
      [`POST ${ITEMS_PATH}`]: () => makeItem({ id: 7, sku: "NEW-1", name: "Gadget" }),
      ...detailRoutes(makeItem({ id: 7, sku: "NEW-1", name: "Gadget" })),
    });

    await user.type(await screen.findByLabelText("SKU"), "new-1");
    await user.type(screen.getByLabelText("Name"), "Gadget");
    await user.selectOptions(screen.getByLabelText("Category"), "1");
    await user.type(screen.getByLabelText("Price"), "4.50");
    await user.click(screen.getByRole("button", { name: "Create item" }));

    expect(await screen.findByRole("heading", { name: "Gadget" })).toBeInTheDocument();
    const post = findCall(fetchMock, "POST");
    const body = post.body;
    expect(body).toEqual({
      sku: "new-1",
      name: "Gadget",
      description: "",
      category: 1,
      price: "4.50",
      reorder_level: "0",
      is_active: true,
    });
    expect(body).not.toHaveProperty("stock");
  });

  it("shows DRF field errors next to their fields", async () => {
    const user = userEvent.setup();
    renderApp("/items/new", {
      [`POST ${ITEMS_PATH}`]: () =>
        validationError({
          sku: ["item with this sku already exists."],
          price: ["Ensure this value is greater than or equal to 0."],
        }),
    });

    await user.type(await screen.findByLabelText("SKU"), "AB-1");
    await user.type(screen.getByLabelText("Name"), "Widget");
    await user.selectOptions(screen.getByLabelText("Category"), "1");
    await user.type(screen.getByLabelText("Price"), "4.50");
    await user.click(screen.getByRole("button", { name: "Create item" }));

    expect(await screen.findByText("item with this sku already exists.")).toHaveAttribute(
      "id",
      "sku-error",
    );
    expect(screen.getByLabelText("SKU")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Ensure this value is greater than or equal to 0.")).toHaveAttribute(
      "id",
      "price-error",
    );
    expect(screen.getByLabelText("Name")).not.toHaveAttribute("aria-invalid");
  });

  it("rejects a negative price in the browser and never posts", async () => {
    const user = userEvent.setup();
    const fetchMock = renderApp("/items/new");

    await user.type(await screen.findByLabelText("SKU"), "AB-1");
    await user.type(screen.getByLabelText("Name"), "Widget");
    await user.selectOptions(screen.getByLabelText("Category"), "1");
    await user.type(screen.getByLabelText("Price"), "-1");
    await user.click(screen.getByRole("button", { name: "Create item" }));

    expect(await screen.findByText("Price must be 0 or more.")).toHaveAttribute(
      "id",
      "price-error",
    );
    expect(screen.getByLabelText("Price")).toHaveAttribute("min", "0");
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("shows non-field errors at the top of the form", async () => {
    const user = userEvent.setup();
    renderApp("/items/new", {
      [`POST ${ITEMS_PATH}`]: () => validationError({ non_field_errors: ["Duplicate item."] }),
    });

    await user.type(await screen.findByLabelText("SKU"), "AB-1");
    await user.type(screen.getByLabelText("Name"), "Widget");
    await user.selectOptions(screen.getByLabelText("Category"), "1");
    await user.type(screen.getByLabelText("Price"), "4.50");
    await user.click(screen.getByRole("button", { name: "Create item" }));

    expect(await screen.findByText("Duplicate item.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to items" })).toHaveAttribute("href", "/items");
  });

  it("loads every page of categories so the dropdown is not truncated", async () => {
    const pageSizes: (string | null)[] = [];
    const categoryPage = ({ params }: { params: URLSearchParams }) => {
      pageSizes.push(params.get("page_size"));
      const current = Number(params.get("page"));
      const results = [{ id: current, name: `Cat ${current}` }];
      return { count: 2, next: current < 2 ? "http://x/?page=2" : null, previous: null, results };
    };
    renderApp("/items/new", {
      "GET /api/v1/categories/": categoryPage,
      [`POST ${ITEMS_PATH}`]: () => makeItem({ id: 7 }),
      ...detailRoutes(makeItem({ id: 7 })),
    });

    expect(await screen.findByRole("option", { name: "Cat 2" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Cat 1" })).toBeInTheDocument();
    expect(pageSizes).toEqual(["100", "100"]);
  });

  it("shows a message for non-staff users and never requests categories or posts", async () => {
    const fetchMock = renderApp("/items/new", {}, CLERK_USER);

    expect(await screen.findByText("You are not allowed to manage items.")).toBeInTheDocument();
    expect(screen.queryByLabelText("SKU")).not.toBeInTheDocument();
    const urls = fetchMock.mock.calls.map(([url]) => url);
    expect(urls.some((url) => url.startsWith("/api/v1/categories/"))).toBe(false);
  });
});

describe("ItemEditPage", () => {
  it("prefills the form, sends only editable fields and returns to the item", async () => {
    const user = userEvent.setup();
    let saved = makeItem({ name: "Widget", stock: 5 });
    const fetchMock = renderApp("/items/1/edit", {
      [`GET ${ITEM_PATH}`]: () => saved,
      [`PATCH ${ITEM_PATH}`]: ({ body }) => {
        saved = makeItem({ name: String(body.name), stock: 5 });
        return saved;
      },
      "GET /api/v1/movements/": () => page([]),
      "GET /api/v1/suppliers/": () => page([]),
    });

    const name = await screen.findByLabelText("Name");
    expect(name).toHaveValue("Widget");
    expect(screen.getByLabelText("Price")).toHaveValue(9.99);

    await user.clear(name);
    await user.type(name, "Better widget");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(true),
    );
    const patch = findCall(fetchMock, "PATCH");
    const body = patch.body;
    expect(body.name).toBe("Better widget");
    expect(body).not.toHaveProperty("stock");
    expect(await screen.findByRole("heading", { name: "Better widget" })).toBeInTheDocument();
  });

  it("shows field errors from a failed save", async () => {
    const user = userEvent.setup();
    renderApp("/items/1/edit", {
      [`GET ${ITEM_PATH}`]: () => makeItem(),
      [`PATCH ${ITEM_PATH}`]: () =>
        validationError({ reorder_level: ["A valid integer is required."] }),
    });

    await user.click(await screen.findByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("A valid integer is required.")).toHaveAttribute(
      "id",
      "reorder_level-error",
    );
    expect(screen.getByLabelText("Reorder level")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows a message for non-staff users and never loads the item", async () => {
    const fetchMock = renderApp("/items/1/edit", {}, CLERK_USER);

    expect(await screen.findByText("You are not allowed to manage items.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    const urls = fetchMock.mock.calls.map(([url]) => url);
    expect(urls).not.toContain(ITEM_PATH);
    expect(urls.some((url) => url.startsWith("/api/v1/categories/"))).toBe(false);
  });
});
