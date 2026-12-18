import { describe, expect, it } from "vitest";
import { OMNIA_TIER } from "../../main/inventory/eeLogPicker";
import { overlayEntries, overlayHeader } from "../../src/app/overlayLogic";
import type { RelicEntry, RelicView } from "../../shared/api";

function entry(id: string, tier: string, helps: string[], owned = false): RelicEntry {
  const rows = helps.map((itemName) => ({
    itemName,
    key: itemName.toLowerCase(),
    rarity: null,
    chance: null,
    chances: {},
  }));
  return {
    id,
    tier,
    table: id.split(" ")[1] ?? id,
    own: { states: { Intact: owned ? 1 : 0 }, total: owned ? 1 : 0, anyOwned: owned },
    icon: null,
    helps: rows,
    rewards: rows.map((r) => ({ ...r, owned: false })),
    chanceSums: {},
  };
}

const ENTRIES = [
  entry("Lith A1", "Lith", ["Ash Prime Chassis"]),
  entry("Meso M1", "Meso", ["Baruuk Prime Systems"], true),
  entry("Neo N1", "Neo", []), // nothing needed -> never shown
];
const VIEW: RelicView = {
  hasInventory: true,
  totalTables: 3,
  ownedTables: 1,
  neededTables: 2,
  byTier: [],
  entries: ENTRIES,
};

describe("overlay list logic (M6.3b)", () => {
  it("header text per tier context", () => {
    expect(overlayHeader(null)).toBe("Relic helper — tier unknown");
    expect(overlayHeader("Axi")).toBe("Relic helper — Axi fissure");
    expect(overlayHeader(OMNIA_TIER)).toBe("Relic helper — Omnia (any tier)");
  });

  it("no view -> no rows; needed rows only", () => {
    expect(overlayEntries(null, null, "")).toEqual([]);
    expect(overlayEntries(VIEW, null, "").map((e) => e.id)).toEqual(["Lith A1", "Meso M1"]);
  });

  it("concrete tier narrows; Omnia and null show every era", () => {
    expect(overlayEntries(VIEW, "Lith", "").map((e) => e.id)).toEqual(["Lith A1"]);
    expect(overlayEntries(VIEW, "Axi", "")).toEqual([]);
    expect(overlayEntries(VIEW, OMNIA_TIER, "")).toHaveLength(2);
    expect(overlayEntries(VIEW, null, "")).toHaveLength(2);
  });

  it("search matches relic id, table id and reward names (trimmed, case-insensitive)", () => {
    expect(overlayEntries(VIEW, null, "  MESO  ").map((e) => e.id)).toEqual(["Meso M1"]);
    expect(overlayEntries(VIEW, null, "baruuk").map((e) => e.id)).toEqual(["Meso M1"]);
    expect(overlayEntries(VIEW, null, "a1").map((e) => e.id)).toEqual(["Lith A1"]);
    expect(overlayEntries(VIEW, null, "zzz")).toEqual([]);
  });
});
