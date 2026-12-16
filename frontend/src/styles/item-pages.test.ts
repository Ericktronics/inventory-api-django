import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const frontendRoot = join(here, "..", "..");
const css = readFileSync(join(here, "item-pages.css"), "utf8");

function source(relative: string): string {
  return readFileSync(join(frontendRoot, relative), "utf8");
}

describe("item-pages.css", () => {
  it("uses tokens only, no hard-coded colours", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(rgb|rgba|hsl|hsla)\(/);
  });

  it.each([
    ["src/components/ItemForm.tsx", "item-form"],
    ["src/components/ResourceForm.tsx", "resource-form"],
    ["src/components/MovementForm.tsx", "movement-form"],
  ])("styles the form class used by %s", (file, className) => {
    expect(source(file)).toContain(`className="${className}"`);
    expect(css).toMatch(new RegExp(`\\.${className}[ ,{]`));
  });

  it("lays out forms in two columns on desktop and one on mobile", () => {
    expect(css).toMatch(/grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    const mobile = /@media \(max-width: 640px\) \{([\s\S]*?)\n\}/.exec(css);
    expect(mobile).not.toBeNull();
    expect(mobile?.[1]).toContain("grid-template-columns: minmax(0, 1fr)");
  });

  it("colours inline field errors with the danger token", () => {
    expect(css).toMatch(/\.field-errors \{[^}]*color: var\(--color-danger\)/);
    expect(readFileSync(join(here, "base.css"), "utf8")).toMatch(
      /\.error,\s*\.field-error \{\s*color: var\(--color-danger\)/,
    );
  });
});
