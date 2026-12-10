import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findCall, jsonResponse, stubFetch } from "../test/fetchStub.ts";
import { rowOf } from "../test/dom.ts";
import SuppliersPage from "./SuppliersPage.tsx";

const auth = vi.hoisted(() => ({ user: null as { username: string; is_staff: boolean } | null }));
vi.mock("../auth/AuthContext.tsx", () => ({
  useAuth: () => ({ user: auth.user }),
}));

const SUPPLIERS = [
  { id: 1, name: "Acme", email: "sales@acme.test", phone: "555-0100", is_active: true },
  { id: 2, name: "Old Co", email: "", phone: "", is_active: false },
];

function listResponse(results = SUPPLIERS) {
  return jsonResponse({ count: results.length, next: null, previous: null, results });
}

beforeEach(() => {
  auth.user = { username: "ada", is_staff: true };
});

describe("SuppliersPage", () => {
  it("lists suppliers with status and staff actions", async () => {
    stubFetch(() => listResponse());
    render(<SuppliersPage />);

    const row = rowOf(await screen.findByText("Acme"));
    expect(within(row).getByText("Active")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Retire" })).toBeInTheDocument();
    // Retired suppliers cannot be retired again.
    const retired = rowOf(screen.getByText("Old Co"));
    expect(within(retired).queryByRole("button", { name: "Retire" })).not.toBeInTheDocument();
  });

  it("retires a supplier by sending is_active false as JSON", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const fetchMock = stubFetch((path, init) => {
      if (init?.method === "PATCH") return jsonResponse({ ...SUPPLIERS[0], is_active: false });
      return listResponse();
    });
    render(<SuppliersPage />);

    const row = rowOf(await screen.findByText("Acme"));
    await user.click(within(row).getByRole("button", { name: "Retire" }));

    const patch = findCall(fetchMock, "PATCH");
    expect(patch.path).toBe("/api/v1/suppliers/1/");
    expect(patch.body).toEqual({ is_active: false });
  });

  it("shows the duplicate-name error next to the name field", async () => {
    const user = userEvent.setup();
    stubFetch((path, init) => {
      if (init?.method === "POST") {
        return jsonResponse({ name: ["A supplier with this name already exists."] }, 400);
      }
      return listResponse();
    });
    render(<SuppliersPage />);
    await screen.findByText("Acme");

    await user.click(screen.getByRole("button", { name: "New supplier" }));
    await user.type(screen.getByLabelText("Name"), "acme");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(await screen.findByText("A supplier with this name already exists.")).toHaveClass(
      "text-destructive",
    );
    expect(screen.getByLabelText("Name")).toHaveValue("acme");
  });

  it("hides create, edit and retire from non-staff users", async () => {
    auth.user = { username: "bob", is_staff: false };
    stubFetch(() => listResponse());
    render(<SuppliersPage />);

    expect(await screen.findByText("Acme")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New supplier" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retire" })).not.toBeInTheDocument();
  });

  it("shows the API error when loading fails", async () => {
    stubFetch(() => jsonResponse({ detail: "Server exploded." }, 500));
    render(<SuppliersPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Server exploded.");
  });
});
