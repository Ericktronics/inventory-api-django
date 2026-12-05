import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findCall, jsonResponse, stubFetch } from "../test/fetchStub.ts";
import { rowOf } from "../test/dom.ts";
import CategoriesPage from "./CategoriesPage.tsx";

const auth = vi.hoisted(() => ({ user: null as { username: string; is_staff: boolean } | null }));
vi.mock("../auth/AuthContext.tsx", () => ({
  useAuth: () => ({ user: auth.user }),
}));

const CATEGORIES = [
  { id: 1, name: "Bolts", description: "Fasteners", item_count: 3 },
  { id: 2, name: "Tools", description: "", item_count: 0 },
];

function listResponse(results = CATEGORIES) {
  return jsonResponse({ count: results.length, next: null, previous: null, results });
}

beforeEach(() => {
  auth.user = { username: "ada", is_staff: true };
});

describe("CategoriesPage", () => {
  it("shows item counts and staff actions", async () => {
    stubFetch(() => listResponse());
    render(<CategoriesPage />);

    const row = rowOf(await screen.findByText("Bolts"));
    expect(within(row).getByText("3")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Delete" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New category" })).toBeInTheDocument();
  });

  it("creates a category with a JSON body", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch((path, init) => {
      if (init?.method === "POST") return jsonResponse({ id: 3, name: "Paint" }, 201);
      return listResponse();
    });
    render(<CategoriesPage />);
    await screen.findByText("Bolts");

    await user.click(screen.getByRole("button", { name: "New category" }));
    await user.type(screen.getByLabelText("Name"), "Paint");
    await user.click(screen.getByRole("button", { name: "Create" }));

    const post = findCall(fetchMock, "POST");
    expect(post.path).toBe("/api/v1/categories/");
    expect(post.headers.get("Content-Type")).toBe("application/json");
    expect(post.body).toEqual({ name: "Paint", description: "" });
  });

  it("shows the protected error when a used category is deleted", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    stubFetch((path, init) => {
      if (init?.method === "DELETE") {
        return jsonResponse(
          { code: "protected", detail: "Cannot delete: other records depend on this one." },
          409,
        );
      }
      return listResponse();
    });
    render(<CategoriesPage />);

    const row = rowOf(await screen.findByText("Bolts"));
    await user.click(within(row).getByRole("button", { name: "Delete" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This category has items and cannot be deleted.",
    );
  });

  it("hides create, edit and delete from non-staff users", async () => {
    auth.user = { username: "bob", is_staff: false };
    stubFetch(() => listResponse());
    render(<CategoriesPage />);

    expect(await screen.findByText("Tools")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New category" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.getByText("Fasteners")).toBeInTheDocument();
  });

  it("shows the API error when loading fails", async () => {
    stubFetch(() => jsonResponse({ detail: "Server exploded." }, 500));
    render(<CategoriesPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Server exploded.");
  });
});
