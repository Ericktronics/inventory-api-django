import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Layout from "./Layout.tsx";
import StaffOnly from "./StaffOnly.tsx";
import EmptyState from "./EmptyState.tsx";
import ErrorMessage from "./ErrorMessage.tsx";
import Loading from "./Loading.tsx";

const auth = vi.hoisted(() => ({
  user: { username: "ada", is_staff: false } as { username: string; is_staff: boolean } | null,
  logout: vi.fn(),
}));

vi.mock("../auth/AuthContext.tsx", () => ({
  useAuth: () => auth,
}));

beforeEach(() => {
  auth.user = { username: "ada", is_staff: false };
  auth.logout.mockReset();
});

describe("Layout", () => {
  function renderLayout() {
    render(
      <MemoryRouter initialEntries={["/categories"]}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="categories" element={<p>Categories page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  }

  it("shows the main navigation, username and the page outlet", () => {
    renderLayout();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Items" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Categories" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByText("ada")).toBeInTheDocument();
    expect(screen.getByText("Categories page")).toBeInTheDocument();
  });

  it("logs out from the Log out button", async () => {
    renderLayout();
    await userEvent.setup().click(screen.getByRole("button", { name: "Log out" }));
    expect(auth.logout).toHaveBeenCalledOnce();
  });
});

describe("StaffOnly", () => {
  it("hides children from non-staff users with an alert", () => {
    render(
      <StaffOnly>
        <p>Secret form</p>
      </StaffOnly>,
    );
    expect(screen.queryByText("Secret form")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("You are not allowed to manage items.");
  });

  it("shows children to staff users", () => {
    auth.user = { username: "root", is_staff: true };
    render(
      <StaffOnly>
        <p>Secret form</p>
      </StaffOnly>,
    );
    expect(screen.getByText("Secret form")).toBeInTheDocument();
  });
});

describe("shared states", () => {
  it("ErrorMessage renders an alert with the detail, or nothing without an error", () => {
    const { rerender } = render(<ErrorMessage error={{ detail: "Nope" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Nope");
    rerender(<ErrorMessage error={null} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("ErrorMessage falls back to a generic message", () => {
    render(<ErrorMessage error={{}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong.");
  });

  it("Loading shows a status with the default label", () => {
    render(<Loading />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  });

  it("EmptyState shows the title and optional body", () => {
    render(<EmptyState title="No items">Add one to get started.</EmptyState>);
    expect(screen.getByRole("heading", { name: "No items" })).toBeInTheDocument();
    expect(screen.getByText("Add one to get started.")).toBeInTheDocument();
  });
});
