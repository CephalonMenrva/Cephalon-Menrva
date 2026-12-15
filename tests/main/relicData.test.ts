import { describe, expect, it } from "vitest";
import {
  buildRelicTables,
  compareTables,
  tierRank,
  type PepRelicEntry,
} from "../../main/data/relicData";
import type { DropRow } from "../../main/data/dropData";

const row = (over: Partial<DropRow> & Pick<DropRow, "itemName">): DropRow => ({
  key: over.itemName.toLowerCase(),
  rarity: null,
  chance: null,
  rotation: null,
  place: "Axi A1 (Intact)",
  gameMode: null,
  enemyName: null,
  relicTier: "Axi",
  relicName: "A1",
  source: "relic",
  ...over,
});

const pep: Record<string, PepRelicEntry> = {
  // Intentionally reverse-order quality entries: the builder must sort states.
  // Radiant deliberately has no icon: the variant must carry icon: null.
  "/n/T4A1Gold": { era: "Axi", category: "A1", quality: "VPQ_GOLD", icon: "/art/F.png" },
  "/n/T4A1Silver": { era: "Axi", category: "A1", quality: "VPQ_SILVER", icon: "/art/I.png" },
  "/n/T4A1Bronze": { era: "Axi", category: "A1", quality: "VPQ_BRONZE", icon: "/art/E.png" },
  "/n/T4A1Plat": { era: "Axi", category: "A1", quality: "VPQ_PLATINUM" },
  "/n/T4A1dup": { era: "Axi", category: "A1", quality: "VPQ_SILVER", icon: "/art/DUP.png" }, // same state twice
  "/n/noEra": { category: "A1", quality: "VPQ_SILVER" },
  "/n/noCat": { era: "Axi", quality: "VPQ_SILVER" },
  "/n/badQual": { era: "Axi", category: "A1", quality: "VPQ_DIAMOND" },
  "/n/noQual": { era: "Axi", category: "A1" }, // quality missing entirely
  "/n/orphan": { era: "Lith", category: "Z9", quality: "VPQ_SILVER" }, // no drop rows
};

const rows: DropRow[] = [
  row({ itemName: "Trinity Prime Systems", rarity: "Rare", chance: 12.33 }),
  // same reward, refined state -> merged into chances, first row wins
  row({
    itemName: "Trinity Prime Systems",
    rarity: "Rare",
    chance: 10,
    place: "Axi A1 (Radiant)",
  }),
  row({ itemName: "Akstiletto Prime Barrel", rarity: "Uncommon", chance: 25.33 }),
  row({ itemName: "dup once", key: "dup", chance: 25 }), // same key twice -> first wins
  row({ itemName: "dup twice", key: "dup", chance: 10 }),
  row({ itemName: "radiant only", chance: 10, place: "Axi A1 (Radiant)" }), // no Intact row
  row({ itemName: "stateless", chance: 5, place: "Axi A1" }), // no state suffix at all
  row({ itemName: "not a relic", source: "mission", place: "M" }),
  row({ itemName: "no tier", relicTier: null }),
  row({ itemName: "no name", relicName: null }),
  row({ itemName: "Meso B2 Blade", relicTier: "Meso", relicName: "B2", place: "Meso B2 (Intact)" }),
  row({ itemName: "Neo A2 parts", relicTier: "Neo", relicName: "A2", place: "Neo A2 (Intact)" }),
  row({ itemName: "Axi B2 stock", relicTier: "Axi", relicName: "B2", place: "Axi B2 (Intact)" }),
  row({
    itemName: "Immortal thing",
    relicTier: "Eterna",
    relicName: "Immortal C",
    place: "Eterna Immortal C (Intact)",
  }), // chance stays null upstream
];

describe("buildRelicTables (M6.1a)", () => {
  const tables = buildRelicTables(pep, rows);

  it("one record per drop-data relic table, ordered by tier rank then natural table order", () => {
    expect(tables.map((t) => t.id)).toEqual([
      "Meso B2", // tier rank beats table letter
      "Neo A2",
      "Axi A1",
      "Axi B2", // same tier -> natural table order
      "Eterna Immortal C", // unknown tier sorts last
    ]);
  });

  it("joins PEP variants (with icons) and sorts states Exceptional -> Radiant", () => {
    const a1 = tables.find((t) => t.id === "Axi A1")!;
    expect(a1.variants).toEqual([
      { state: "Exceptional", uniqueName: "/n/T4A1Bronze", icon: "/art/E.png" },
      { state: "Intact", uniqueName: "/n/T4A1Silver", icon: "/art/I.png" }, // first wins over dup
      { state: "Flawless", uniqueName: "/n/T4A1Gold", icon: "/art/F.png" },
      { state: "Radiant", uniqueName: "/n/T4A1Plat", icon: null }, // no icon in PEP
    ]);
  });

  it("rewards merge all refinement states, deduped by key (first row wins), alphabetical", () => {
    const a1 = tables.find((t) => t.id === "Axi A1")!;
    expect(a1.rewards).toEqual([
      {
        itemName: "Akstiletto Prime Barrel",
        key: "akstiletto prime barrel",
        rarity: "Uncommon",
        chance: 25.33,
        chances: { Intact: 25.33 },
      },
      { itemName: "dup once", key: "dup", rarity: null, chance: 25, chances: { Intact: 25 } },
      {
        itemName: "radiant only",
        key: "radiant only",
        rarity: null,
        chance: null, // no Intact row -> canonical chance stays null
        chances: { Radiant: 10 },
      },
      {
        itemName: "stateless",
        key: "stateless",
        rarity: null,
        chance: null, // no state suffix -> nothing recorded
        chances: {},
      },
      {
        itemName: "Trinity Prime Systems",
        key: "trinity prime systems",
        rarity: "Rare",
        chance: 12.33,
        chances: { Intact: 12.33, Radiant: 10 },
      },
    ]);
  });

  it("rewards without a chance upstream keep null/empty (ETERNA-style rows)", () => {
    const eterna = tables.find((t) => t.id === "Eterna Immortal C")!;
    expect(eterna.rewards).toEqual([
      {
        itemName: "Immortal thing",
        key: "immortal thing",
        rarity: null,
        chance: null,
        chances: {},
      },
    ]);
  });

  it("drop-only tables get empty variants; PEP-only tables are absent", () => {
    expect(tables.find((t) => t.id === "Neo A2")!.variants).toEqual([]);
    expect(tables.some((t) => t.id === "Lith Z9")).toBe(false);
  });
});

describe("sort helpers", () => {
  it("tierRank: known tiers first, unknown last", () => {
    expect([tierRank("Lith"), tierRank("Vanguard"), tierRank("Eterna")]).toEqual([0, 5, 6]);
  });

  it("compareTables is natural for letter+number, falls back for odd names", () => {
    expect(compareTables("A1", "A10")).toBeLessThan(0);
    expect(compareTables("A1", "B1")).toBeLessThan(0); // prefix less-than
    expect(compareTables("A2", "A10")).toBeLessThan(0);
    expect(compareTables("B1", "A9")).toBeGreaterThan(0);
    expect(compareTables("A", "A1")).toBeLessThan(0); // numeric 0 < 1
    expect(compareTables("A1", "A")).toBeGreaterThan(0); // b letter-only (?? 0 on b)
    expect(compareTables("A1", "Immortal C")).toBeLessThan(0); // b fallback branch
    expect(compareTables("Immortal C", "A1")).toBeGreaterThan(0); // a fallback
    expect(compareTables("A1", "A1")).toBe(0);
  });
});
