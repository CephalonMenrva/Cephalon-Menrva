import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, hexToRgb, relativeLuminance } from "../../src/config/contrast";
import { COLOR_TOKENS, DEFAULT_THEME, THEMES, THEME_NAMES } from "../../src/config/themes";

describe("contrast utils", () => {
  it("parses 3- and 6-digit hex", () => {
    expect(hexToRgb("#fff")).toEqual([255, 255, 255]);
    expect(hexToRgb("#0a0e17")).toEqual([10, 14, 23]);
    expect(() => hexToRgb("nope")).toThrow("not a hex color: nope");
  });

  it("white vs black is 21:1, identical colors are 1:1", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 1);
    expect(contrastRatio("#123456", "#123456")).toBeCloseTo(1, 5);
    expect(relativeLuminance("#000000")).toBe(0);
  });
});

describe("theme presets", () => {
  it("every preset defines exactly the color token set as valid hex", () => {
    for (const name of THEME_NAMES) {
      const colors = THEMES[name];
      expect(Object.keys(colors).sort()).toEqual([...COLOR_TOKENS].sort());
      for (const [token, value] of Object.entries(colors)) {
        expect(value, `${name}.${token}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    }
  });

  it("the default preset mirrors src/styles/tokens.css", () => {
    const css = readFileSync(path.join(process.cwd(), "src", "styles", "tokens.css"), "utf8");
    const declared = new Map<string, string>();
    for (const m of css.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{3,8});/g)) {
      declared.set(m[1], m[2].toLowerCase());
    }
    expect(declared.size).toBeGreaterThanOrEqual(COLOR_TOKENS.length);
    for (const token of COLOR_TOKENS) {
      const norm = (v: string): string =>
        v.length === 4 ? "#" + [...v.slice(1)].map((c) => c + c).join("") : v.toLowerCase();
      expect(norm(declared.get(token) ?? ""), `tokens.css ${token}`).toBeTruthy();
      expect(norm(declared.get(token)!)).toBe(THEMES[DEFAULT_THEME][token]);
    }
  });

  it("every preset meets WCAG AA for body text and 3:1 for accents", () => {
    for (const name of THEME_NAMES) {
      const c = THEMES[name];
      for (const bg of ["bg-deep", "bg-base", "bg-surface", "bg-raised"]) {
        expect(
          contrastRatio(c["text-primary"], c[bg]),
          `${name}: primary text on ${bg}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
      expect(
        contrastRatio(c["text-muted"], c["bg-base"]),
        `${name}: muted text`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(c["accent"], c["bg-base"]), `${name}: accent`).toBeGreaterThanOrEqual(3);
      expect(
        contrastRatio(c["accent-text"], c["accent"]),
        `${name}: text on accent`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
