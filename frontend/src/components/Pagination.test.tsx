import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Pagination from "./Pagination.tsx";

describe("Pagination", () => {
  it("shows the page count and disables Previous on the first page", () => {
    render(<Pagination page={1} count={45} onPageChange={() => {}} />);
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("disables Next on the last page and reports page changes", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Pagination page={3} count={45} onPageChange={onPageChange} />);
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it("treats zero rows as a single page", () => {
    render(<Pagination page={1} count={0} onPageChange={() => {}} />);
    expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
  });
});
