import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const listsCss = readFileSync(join(here, "lists.css"), "utf8");

// The rule body (text between the braces) for the first block whose selector list matches.
function ruleBody(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\n|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(listsCss);
  if (!match) throw new Error(`no rule for ${selector} in lists.css`);
  return match[1];
}

describe("lists.css", () => {
  it("uses only design tokens for colours", () => {
    expect(listsCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(listsCss).not.toMatch(/\brgba?\(/);
  });

  it("does not use !important", () => {
    expect(listsCss).not.toContain("!important");
  });

  it("keeps the table inside a horizontally scrollable wrapper", () => {
    const baseCss = readFileSync(join(here, "base.css"), "utf8");
    expect(baseCss).toMatch(/\.table-wrap\s*\{[^}]*overflow-x:\s*auto/);
  });

  it("gives the table a minimum width on phones so it scrolls rather than squeezing", () => {
    const mobile = /@media \(max-width: 599px\)\s*\{([\s\S]*)\}\s*$/.exec(listsCss);
    expect(mobile).not.toBeNull();
    expect(mobile?.[1]).toMatch(/\.table-wrap table\s*\{\s*min-width:\s*480px/);
  });

  it("right-aligns numeric cells", () => {
    expect(ruleBody("td.num")).toMatch(/text-align:\s*right/);
  });

  it("keeps the filter toolbar wrapping instead of overflowing", () => {
    const toolbar = ruleBody(".toolbar");
    expect(toolbar).toMatch(/flex-wrap:\s*wrap/);
  });
});
