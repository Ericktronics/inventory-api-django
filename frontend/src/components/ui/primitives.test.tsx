import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

describe("shadcn primitives", () => {
  it("renders Button with its label", () => {
    render(<Button>Save item</Button>);

    expect(screen.getByRole("button", { name: "Save item" })).toBeInTheDocument();
  });

  it("renders Badge with its text", () => {
    render(<Badge>Low stock</Badge>);

    expect(screen.getByText("Low stock")).toBeInTheDocument();
  });
});
