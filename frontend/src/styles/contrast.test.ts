import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const tokensCss = readFileSync(join(here, "tokens.css"), "utf8");
const baseCss = readFileSync(join(here, "base.css"), "utf8");

function token(name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(tokensCss);
  if (!match) throw new Error(`token --${name} is missing or not a 6-digit hex colour`);
  return match[1];
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("colour contrast (WCAG 2.2 AA)", () => {
  const textPairs: Array<[string, string]> = [
    ["color-text", "color-page"],
    ["color-text", "color-surface"],
    ["color-muted", "color-page"],
    ["color-muted", "color-surface"],
    ["color-muted", "color-accent-soft"],
    ["color-accent", "color-surface"],
    ["color-accent", "color-page"],
    ["color-danger", "color-surface"],
    ["color-warning", "color-surface"],
    ["color-warning", "color-warning-soft"],
    ["color-on-accent", "color-accent"],
    ["color-on-accent", "color-accent-hover"],
    ["color-on-accent", "color-danger"],
    ["color-text", "color-accent-soft"],
  ];

  it.each(textPairs)("text %s on %s is at least 4.5:1", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });

  const uiPairs: Array<[string, string]> = [
    ["color-border-strong", "color-surface"],
    ["color-focus", "color-surface"],
    ["color-focus", "color-page"],
  ];

  it.each(uiPairs)("component boundary %s on %s is at least 3:1", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(3);
  });
});

describe("design token discipline", () => {
  it("keeps hex colours out of base.css", () => {
    expect(baseCss).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });

  it("uses system-ui as the base font", () => {
    expect(tokensCss).toMatch(/--font-sans:\s*system-ui/);
  });

  it("keeps the original custom property names", () => {
    for (const name of [
      "color-page",
      "color-surface",
      "color-border",
      "color-text",
      "color-muted",
      "color-accent",
      "color-danger",
      "color-warning",
      "font-sans",
      "font-mono",
      "text-sm",
      "text-md",
      "text-lg",
      "text-xl",
      "space-1",
      "space-2",
      "space-3",
      "space-4",
      "space-5",
      "space-6",
      "space-8",
      "radius",
      "nav-width",
      "content-max",
    ]) {
      expect(tokensCss, `--${name}`).toContain(`--${name}:`);
    }
  });
});
