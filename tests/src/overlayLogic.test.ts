import { describe, expect, it } from "vitest";
import { OMNIA_TIER } from "../../main/inventory/eeLogPicker";
import { effectiveTier, overlayEntries, overlayHeader } from "../../src/app/overlayLogic";
import type { RelicEntry, RelicView } from "../../shared/api";

function entry(
  id: string,
  tier: string,
  helps: string[],
  owned = false,
  pinnedRelated = false,
): RelicEntry {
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
    pinnedRelated,
    rewards: rows.map((r) => ({ ...r, owned: false })),
    chanceSums: {},
  };
}

const ENTRIES = [
  entry("Lith A1", "Lith", ["Ash Prime Chassis"]), // unowned -> hidden (owned-only)
  entry("Meso M1", "Meso", ["Baruuk Prime Systems"], true), // owned + needed
  entry("Neo N1", "Neo", []), // nothing needed -> never shown
  entry("Axi X9", "Axi", ["Gara Prime Blueprint"], true, true), // owned, needed, pinned-related
];
const VIEW: RelicView = {
  hasInventory: true,
  totalTables: 4,
  ownedTables: 2,
  neededTables: 3,
  byTier: [],
  entries: ENTRIES,
};

describe("overlay list logic (M6.3b)", () => {
  it("header text per tier context", () => {
    expect(overlayHeader(null)).toBe("Relic helper — tier unknown");
    expect(overlayHeader("Axi")).toBe("Relic helper — Axi fissure");
    expect(overlayHeader(OMNIA_TIER)).toBe("Relic helper — Omnia (any tier)");
    expect(overlayHeader("Neo", true)).toBe("Relic helper — Neo fissure (set)");
    expect(overlayHeader(null, true)).toBe("Relic helper — tier unknown");
  });

  it("effectiveTier: the mission tag wins, the manual lock fills the gap", () => {
    expect(effectiveTier("Axi", "Neo")).toBe("Axi");
    expect(effectiveTier(null, "auto")).toBeNull();
    expect(effectiveTier(null, "Neo")).toBe("Neo");
  });

  it("no view -> no rows; owned + needed rows only", () => {
    expect(overlayEntries(null, null, "")).toEqual([]);
    // Lith A1 is needed but NOT owned -> the in-game picker never offers it.
    expect(overlayEntries(VIEW, null, "").map((e) => e.id)).toEqual(["Meso M1", "Axi X9"]);
  });

  it("concrete tier narrows; Omnia and null show every era", () => {
    expect(overlayEntries(VIEW, "Axi", "").map((e) => e.id)).toEqual(["Axi X9"]);
    expect(overlayEntries(VIEW, "Lith", "")).toEqual([]); // only an unowned table there
    expect(overlayEntries(VIEW, OMNIA_TIER, "")).toHaveLength(2);
    expect(overlayEntries(VIEW, null, "")).toHaveLength(2);
  });

  it("pinned filter keeps only relics tied to pinned items", () => {
    expect(overlayEntries(VIEW, null, "", "pinned").map((e) => e.id)).toEqual(["Axi X9"]);
    expect(overlayEntries(VIEW, "Meso", "", "pinned")).toEqual([]);
  });

  it("pinned-first sorts pinned-related relics to the top, order otherwise stable", () => {
    expect(overlayEntries(VIEW, null, "", "pinned-first").map((e) => e.id)).toEqual([
      "Axi X9",
      "Meso M1",
    ]);
    // same rows as "all", just reordered
    expect(overlayEntries(VIEW, null, "").map((e) => e.id)).toEqual(["Meso M1", "Axi X9"]);
  });

  it("search matches relic id, table id and reward names (trimmed, case-insensitive)", () => {
    expect(overlayEntries(VIEW, null, "  MESO  ").map((e) => e.id)).toEqual(["Meso M1"]);
    expect(overlayEntries(VIEW, null, "baruuk").map((e) => e.id)).toEqual(["Meso M1"]);
    expect(overlayEntries(VIEW, null, "x9").map((e) => e.id)).toEqual(["Axi X9"]);
    expect(overlayEntries(VIEW, null, "zzz")).toEqual([]);
    // search composes with the pinned filter
    expect(overlayEntries(VIEW, null, "baruuk", "pinned")).toEqual([]);
  });
});
