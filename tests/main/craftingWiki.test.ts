import { describe, expect, it } from "vitest";
import {
  buildDbNameIndex,
  lookupDbEntry,
  parseUsageWikiText,
  stripNameDecoration,
} from "../../main/crafting/wiki";
import type { ItemDbEntry } from "../../main/data/itemDb/types";

function entry(uniqueName: string, name: string): ItemDbEntry {
  return {
    uniqueName,
    name,
    category: "primary",
    type: "Rifle",
    isPrime: false,
    variantType: null,
    baseUniqueName: null,
    parts: [],
    craftRequires: [],
    tradable: false,
    buildPrice: null,
    icon: null,
  };
}

describe("parseUsageWikiText (M6.8)", () => {
  const WIKI = [
    "{{Guide|Type = Guide PSA}}",
    "==Recipe Checklist==",
    "===Primary Weapon Recipes==",
    "{{Checklist|",
    "* {{Weapon|Cernos}} → {{Weapon|Mutalist Cernos}}",
    "* {{Weapon|Drakgoon}} → {{Weapon|Zarr}}",
    "* {{Weapon|Miter}} + {{Weapon|Hikou}} → {{Weapon|Panthera}}",
    "}}",
  ].join("\n");

  it("parses every checklist bullet in page order", () => {
    expect(parseUsageWikiText(WIKI)).toEqual([
      { ingredient: "Cernos", count: 1, consumer: "Mutalist Cernos" },
      { ingredient: "Drakgoon", count: 1, consumer: "Zarr" },
      { ingredient: "Miter", count: 1, consumer: "Panthera" },
      { ingredient: "Hikou", count: 1, consumer: "Panthera" },
    ]);
  });

  it("counts repeated ingredients and multiple distinct ones", () => {
    const pairs = parseUsageWikiText(WIKI);
    expect(pairs).toContainEqual({ ingredient: "Miter", count: 1, consumer: "Panthera" });
    expect(pairs).toContainEqual({ ingredient: "Hikou", count: 1, consumer: "Panthera" });
  });

  it("same weapon listed twice means quantity 2", () => {
    const pairs = parseUsageWikiText("* {{Weapon|Bolto}} + {{Weapon|Bolto}} → {{Weapon|Akbolto}}");
    expect(pairs).toEqual([{ ingredient: "Bolto", count: 2, consumer: "Akbolto" }]);
  });

  it("ignores trailing notes and CRLF line endings", () => {
    const pairs = parseUsageWikiText(
      "* {{Weapon|Bolto}} + {{Weapon|Bolto}} → {{Weapon|Akbolto}}<br><small>Note here</small>\r\n",
    );
    expect(pairs).toEqual([{ ingredient: "Bolto", count: 2, consumer: "Akbolto" }]);
  });

  it("skips prose bullets, headings and lines without weapon refs", () => {
    const text = [
      "This article is an interactive checklist. Note that {{Weapon|Dual Kamas}} are products.",
      "* a plain prose bullet → still prose",
      "* {{Weapon|Lato}}", // no arrow
      "==Heading ==",
    ].join("\n");
    expect(parseUsageWikiText(text)).toEqual([]);
  });

  it("merges repeated pairs keeping the highest multiplicity", () => {
    const pairs = parseUsageWikiText(
      [
        "* {{Weapon|Bolto}} → {{Weapon|Akbolto}}",
        "* {{Weapon|Bolto}} + {{Weapon|Bolto}} → {{Weapon|Akbolto}}",
        "* {{Weapon|Bolto}} + {{Weapon|Bolto}} → {{Weapon|Akbolto}}", // same count: kept as-is
      ].join("\n"),
    );
    expect(pairs).toEqual([{ ingredient: "Bolto", count: 2, consumer: "Akbolto" }]);
  });
});

describe("name resolution", () => {
  const index = buildDbNameIndex([
    entry("/w/dark", "Dark Split-Sword"),
    entry("/w/bolto", "Bolto"),
    entry("/w/bolto2", "Bolto"), // duplicate display name: first wins
  ]);

  it("stripNameDecoration removes trailing parentheticals only", () => {
    expect(stripNameDecoration("Dark Split-Sword (Heavy Blade)")).toBe("Dark Split-Sword");
    expect(stripNameDecoration("Bolto")).toBe("Bolto");
    expect(stripNameDecoration("  Tipedo  ")).toBe("Tipedo");
  });

  it("lookup is case-insensitive with a decorated-name fallback", () => {
    expect(lookupDbEntry(index, "BOLTO")?.uniqueName).toBe("/w/bolto");
    expect(lookupDbEntry(index, "dark split-sword (heavy blade)")?.uniqueName).toBe("/w/dark");
    expect(lookupDbEntry(index, "No Such Weapon")).toBeUndefined();
  });

  it("an empty entry list yields an empty index", () => {
    expect(buildDbNameIndex([]).size).toBe(0);
  });
});
