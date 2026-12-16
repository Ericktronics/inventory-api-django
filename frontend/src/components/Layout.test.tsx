import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, renderApp } from "../test/inventoryStub.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Layout", () => {
  it("lists the main navigation links inside the Main landmark", async () => {
    renderApp("/items", { "GET /api/v1/items/": () => page([]) });

    const nav = await screen.findByRole("navigation", { name: "Main" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Items",
      "Low stock",
      "Categories",
      "Suppliers",
    ]);
  });

  it("marks only the link for the current page as aria-current", async () => {
    renderApp("/suppliers", { "GET /api/v1/suppliers/": () => page([]) });

    const nav = await screen.findByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Suppliers" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Items" })).not.toHaveAttribute("aria-current");
  });

  it("shows the signed-in username and logs out through the API", async () => {
    const user = userEvent.setup();
    const fetchMock = renderApp("/items", {
      "GET /api/v1/items/": () => page([]),
      "POST /api/v1/auth/logout/": () => new Response(null, { status: 204 }),
    });

    expect(await screen.findByText("ada")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Log out" }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain("/api/v1/auth/logout/"),
    );
  });

  it("keeps the main content in a single main landmark", async () => {
    renderApp("/items", { "GET /api/v1/items/": () => page([]) });

    await screen.findByRole("navigation", { name: "Main" });
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });
});
