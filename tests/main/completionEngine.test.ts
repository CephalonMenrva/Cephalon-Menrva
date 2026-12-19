import { describe, expect, it } from "vitest";
import type { ItemDb, ItemDbEntry } from "../../main/data/itemDb/types";
import { normalizeInventory } from "../../main/inventory/normalize";
import {
  CHECKLIST_EXCLUDED_TYPES,
  buildChecklist,
  buildExcluded,
  percentMastered,
  rankEasiest,
  stageFor,
  summarize,
} from "../../main/completion/engine";
import {
  EMPTY_OVERRIDES,
  sanitizeOverrides,
  toggleExclude,
  togglePin,
} from "../../main/completion/overrides";
import type { CompletionOverrides } from "../../main/completion/types";
import { STAGES } from "../../main/completion/types";

describe("stage contract", () => {
  it("stage ladder order matches SPEC §1", () => {
    expect(STAGES).toEqual(["missing", "partial", "built", "mastered"]);
  });
});

function entry(partial: Partial<ItemDbEntry> & { uniqueName: string; name: string }): ItemDbEntry {
  return {
    category: "warframe",
    type: "Warframe",
    isPrime: false,
    variantType: null,
    baseUniqueName: null,
    parts: [],
    craftRequires: [],
    tradable: false,
    buildPrice: null,
    icon: null,
    ...partial,
  };
}

const ASH = entry({
  uniqueName: "/wf/ash",
  name: "Ash",
  icon: "Ash.png",
  buildPrice: 15000,
  parts: [
    { uniqueName: "/part/ash chassis", name: "Ash Chassis", icon: null },
    { uniqueName: "/part/ash neuro", name: "Ash Neuroptics", icon: null },
    { uniqueName: "/part/ash sys", name: "Ash Systems", icon: null },
  ],
});
const ASH_PRIME = entry({
  uniqueName: "/wf/ashprime",
  name: "Ash Prime",
  isPrime: true,
  category: "warframe",
  icon: "AshPrime.png",
  buildPrice: 25000,
  craftRequires: [
    { uniqueName: "/res/ferrite", name: "Ferrite", icon: null, count: 1500 },
    { uniqueName: "/res/gallium", name: "Gallium", icon: "Gallium.png", count: 15 },
  ],
});
const SKANA = entry({
  uniqueName: "/w/skana",
  name: "Skana",
  category: "primary",
  type: "Rifle",
  buildPrice: 15000,
});
const ZAW = entry({ uniqueName: "/w/zhailu", name: "Zhaeilu", type: "Zaw Component" });
// Kuva weapon: whole Fortress/Lich mechanic, no farmable blueprint (0 parts,
// cheap build price — exactly the row the old ranker floated to the top).
// Kept out of the shared DB (its exact row lists are asserted elsewhere);
// the ranker tests splice it in locally.
const KUVA = entry({
  uniqueName: "/w/kuvozarr",
  name: "Kuva Zarr",
  category: "secondary",
  type: "Shotgun",
  buildPrice: 10000,
});

const DB: ItemDb = {
  schema: 1,
  builtAt: "2026-12-01T00:00:00Z",
  sources: { pep: "x", wfcdItems: "y" },
  entries: [ASH, ASH_PRIME, SKANA, ZAW],
};

function inv(
  levels: Record<string, number>,
  extras: string[] = [],
): ReturnType<typeof normalizeInventory> {
  return normalizeInventory(
    {
      ItemLevels: Object.entries(levels).map(([ItemTypeSA, Level]) => ({ ItemTypeSA, Level })),
      Inventory: extras.map((ItemTypeId) => ({ ItemTypeId, ItemCount: 1 })),
    },
    { fetchedAt: "2026-12-02T00:00:00Z" },
  );
}

describe("stageFor — the progress ladder (SPEC §1)", () => {
  it("mastered / built / crafted-unranked / parts-partial / missing", () => {
    expect(stageFor(ASH, inv({ "/wf/ash": 30 }))).toBe("mastered");
    expect(stageFor(ASH, inv({ "/wf/ash": 12 }))).toBe("built");
    expect(stageFor(ASH, inv({}, ["/wf/ash"]))).toBe("built"); // crafted, never ranked
    expect(stageFor(ASH, inv({}, ["/part/ash sys"]))).toBe("partial"); // one part owned
    expect(stageFor(ASH, inv({}))).toBe("missing");
    expect(stageFor(ASH, null)).toBe("missing"); // no inventory loaded
  });

  it("regression: a crafted-but-unranked frame in the grouped live format stages as built", () => {
    // Real-world shape (Lavos Prime report 2026-12-16): inventory.php lists
    // the assembled frame with XP 0 until it is ranked. It must show under
    // Unmastered (built), not as a parts-missing partial.
    const live = normalizeInventory(
      { Suits: [{ ItemType: "/wf/ashprime", ItemCount: 1, XP: 0 }] },
      { fetchedAt: "2026-12-02T00:00:00Z" },
    );
    expect(stageFor(ASH_PRIME, live)).toBe("built");
    // …and the same frame at any positive sub-rank XP stays built.
    const ranked = normalizeInventory(
      { Suits: [{ ItemType: "/wf/ashprime", ItemCount: 1, XP: 12_345 }] },
      { fetchedAt: "2026-12-02T00:00:00Z" },
    );
    expect(stageFor(ASH_PRIME, ranked)).toBe("built");
  });
});

describe("buildChecklist", () => {
  it("one row per in-scope entry; Zaw components excluded", () => {
    const rows = buildChecklist(DB, null, EMPTY_OVERRIDES);
    expect(rows.map((r) => r.uniqueName)).toEqual(["/wf/ash", "/wf/ashprime", "/w/skana"]);
    expect(rows.map((r) => r.icon)).toEqual(["Ash.png", "AshPrime.png", null]); // M6.5 passthrough
    expect(CHECKLIST_EXCLUDED_TYPES.has("Zaw Component")).toBe(true);
  });

  it("applies user exclusions + pins, and marks owned parts", () => {
    const o: CompletionOverrides = { pinned: ["/w/skana"], excluded: ["/wf/ashprime"] };
    const rows = buildChecklist(DB, inv({}, ["/part/ash chassis"]), o);
    expect(rows.map((r) => r.uniqueName)).toEqual(["/wf/ash", "/w/skana"]);
    const ash = rows[0];
    expect(ash.parts.map((p) => p.owned)).toEqual([true, false, false]);
    expect(rows[1].pinned).toBe(true);
    expect(ash.level).toBe(0);
  });

  it("carries mastery level through to the row", () => {
    const rows = buildChecklist(DB, inv({ "/wf/ash": 30, "/w/skana": 7 }), EMPTY_OVERRIDES);
    expect(rows[0]).toMatchObject({ stage: "mastered", level: 30 });
    expect(rows[2]).toMatchObject({ stage: "built", level: 7 });
  });

  it("carries isPrime and joins craftRequires have/needed from inventory (P2)", () => {
    const rows = buildChecklist(DB, inv({}, ["/res/ferrite"]), EMPTY_OVERRIDES);
    const ashPrime = rows.find((r) => r.uniqueName === "/wf/ashprime")!;
    expect(ashPrime.isPrime).toBe(true);
    expect(ashPrime.parts.map((p) => p.icon)).toEqual([]);
    expect(ashPrime.craftRequires).toEqual([
      { uniqueName: "/res/ferrite", name: "Ferrite", icon: null, needed: 1500, have: 1 },
      { uniqueName: "/res/gallium", name: "Gallium", icon: "Gallium.png", needed: 15, have: 0 },
    ]);
  });
});

describe("buildExcluded — the Excluded view's rows", () => {
  it("lists only excluded items, newest first (the overrides list is append-order)", () => {
    const o: CompletionOverrides = { pinned: [], excluded: ["/wf/ashprime", "/wf/ash"] };
    const rows = buildExcluded(DB, null, o);
    expect(rows.map((r) => r.uniqueName)).toEqual(["/wf/ash", "/wf/ashprime"]);
  });

  it("skips stale names that no longer match the database", () => {
    const o: CompletionOverrides = { pinned: [], excluded: ["/wf/removed", "/w/skana"] };
    expect(buildExcluded(DB, null, o).map((r) => r.uniqueName)).toEqual(["/w/skana"]);
  });

  it("empty overrides -> empty list", () => {
    expect(buildExcluded(DB, null, EMPTY_OVERRIDES)).toEqual([]);
  });

  it("rows stay inventory-fresh and carry pins; excluded items leave buildChecklist", () => {
    const o: CompletionOverrides = { pinned: ["/wf/ash"], excluded: ["/wf/ash", "/w/skana"] };
    const i = inv({ "/wf/ash": 12 }, ["/part/ash chassis"]);
    const rows = buildExcluded(DB, i, o);
    expect(rows.map((r) => r.uniqueName)).toEqual(["/w/skana", "/wf/ash"]); // newest first
    const ash = rows[1];
    expect(ash).toMatchObject({ stage: "built", level: 12, pinned: true });
    expect(ash.parts.map((p) => p.owned)).toEqual([true, false, false]);
    expect(buildChecklist(DB, i, o).map((r) => r.uniqueName)).toEqual(["/wf/ashprime"]);
  });

  it("the Zaw type filter does not apply — exclusion is a user choice", () => {
    const o: CompletionOverrides = { pinned: [], excluded: ["/w/zhailu"] };
    expect(buildExcluded(DB, null, o).map((r) => r.uniqueName)).toEqual(["/w/zhailu"]);
  });
});

describe("summarize", () => {
  const rows = buildChecklist(DB, inv({ "/wf/ash": 30, "/w/skana": 5 }), EMPTY_OVERRIDES);
  const s = summarize(rows, inv({ "/wf/ash": 30, "/w/skana": 5 }));

  it("counts every stage and rounds percent to 1 decimal", () => {
    expect(s.counts).toEqual({ missing: 1, partial: 0, built: 1, mastered: 1 });
    expect(s.total).toBe(3);
    expect(s.percent).toBe(33.3);
    expect(s.hasInventory).toBe(true);
    expect(s.inventoryFetchedAt).toBe("2026-12-02T00:00:00Z");
    expect(s.easiest.map((e) => e.name)).toEqual(["Skana", "Ash Prime"]);
  });

  it("per-category breakdown in stable order, empty categories omitted", () => {
    expect(s.byCategory.map((c) => [c.category, c.total, c.percent])).toEqual([
      ["warframe", 2, 50],
      ["primary", 1, 0],
    ]);
  });

  it("prime totals per category, counting mastered primes too (P2)", () => {
    const wf = s.byCategory.find((c) => c.category === "warframe")!;
    expect(wf.prime).toEqual({ total: 1, mastered: 0 });
    // Ash Prime mastered as well -> prime.mastered increments.
    const s2 = summarize(
      buildChecklist(
        DB,
        inv({ "/wf/ash": 30, "/w/skana": 5, "/wf/ashprime": 30 }),
        EMPTY_OVERRIDES,
      ),
      inv({ "/wf/ash": 30, "/w/skana": 5, "/wf/ashprime": 30 }),
    );
    expect(s2.byCategory.find((c) => c.category === "warframe")!.prime).toEqual({
      total: 1,
      mastered: 1,
    });
    expect(s2.byCategory.find((c) => c.category === "primary")!.prime).toEqual({
      total: 0,
      mastered: 0,
    });
  });

  it("no inventory -> all missing, hasInventory false", () => {
    const s0 = summarize(buildChecklist(DB, null, EMPTY_OVERRIDES), null);
    expect(s0.counts.missing).toBe(3);
    expect(s0.hasInventory).toBe(false);
    expect(s0.inventoryFetchedAt).toBeNull();
  });

  it("percentMastered edge cases", () => {
    expect(percentMastered(0, 0)).toBe(0);
    expect(percentMastered(2, 2)).toBe(100);
    expect(percentMastered(1, 3)).toBe(33.3);
  });
});

describe("rankEasiest — dashboard widget ordering", () => {
  it("fewest missing parts, then cheapest, then name; mastered excluded", () => {
    const rows = buildChecklist(DB, null, EMPTY_OVERRIDES);
    // ASH is the only multi-part row (3 missing, score 3); the single-part
    // penalty drops Skana and Ash Prime (0 parts tracked, score 5) below it
    // no matter how cheap they are — thin tracking usually hides a
    // market/alert/quest/mechanic acquisition, not a farmable drop.
    expect(rankEasiest(rows, 10).map((r) => r.name)).toEqual(["Ash", "Skana", "Ash Prime"]);
    expect(rankEasiest(rows, 2).map((r) => r.name)).toEqual(["Ash", "Skana"]);
    expect(rankEasiest(rows, 0)).toEqual([]);
    expect(rankEasiest(rows, -3)).toEqual([]);
  });

  it("progress inside a class still floats: a nearly-built frame leads", () => {
    // Ash with one part owned (2 missing, score 2) still leads both
    // single-part rows; the penalty never inverts within-class ordering.
    const rows = buildChecklist(DB, inv({}, ["/part/ash chassis"]), EMPTY_OVERRIDES);
    expect(rankEasiest(rows, 10).map((r) => r.name)).toEqual(["Ash", "Skana", "Ash Prime"]);
  });

  it("mastered rows never show up", () => {
    const rows = buildChecklist(DB, inv({ "/w/skana": 30 }), EMPTY_OVERRIDES);
    expect(rankEasiest(rows, 10).map((r) => r.name)).toEqual(["Ash", "Ash Prime"]);
  });

  it("Kuva weapons stay hidden while any normal target remains", () => {
    const db: ItemDb = { ...DB, entries: [...DB.entries, KUVA] };
    const rows = buildChecklist(db, null, EMPTY_OVERRIDES);
    // Kuva Zarr is 0-part and the cheapest row — the penalty alone would
    // still float it; the mechanic-hide keeps it out entirely.
    expect(rankEasiest(rows, 10).map((r) => r.name)).toEqual(["Ash", "Skana", "Ash Prime"]);
  });

  it("Kuva weapons surface only when they are the last ones left", () => {
    const db: ItemDb = { ...DB, entries: [...DB.entries, KUVA] };
    const i = inv({ "/wf/ash": 30, "/wf/ashprime": 30, "/w/skana": 30 });
    const rows = buildChecklist(db, i, EMPTY_OVERRIDES);
    expect(rankEasiest(rows, 10).map((r) => r.name)).toEqual(["Kuva Zarr"]);
  });

  it("full tie (same parts, no price) sorts by name", () => {
    const tie: ItemDb = {
      ...DB,
      entries: [
        entry({
          uniqueName: "/wf/zephyr",
          name: "Zephyr",
          parts: [{ uniqueName: "/part/z", name: "Z Chassis", icon: null }],
        }),
        entry({
          uniqueName: "/wf/mag",
          name: "Mag",
          parts: [{ uniqueName: "/part/m", name: "M Chassis", icon: null }],
        }),
        entry({
          uniqueName: "/wf/nova",
          name: "Nova",
          parts: [{ uniqueName: "/part/n", name: "N Chassis", icon: null }],
        }),
      ],
    };
    expect(rankEasiest(buildChecklist(tie, null, EMPTY_OVERRIDES), 10).map((r) => r.name)).toEqual([
      "Mag",
      "Nova",
      "Zephyr",
    ]);
  });
});

describe("overrides sanitize + toggle", () => {
  it("junk input -> empty; junk rows dropped; duplicates merged", () => {
    expect(sanitizeOverrides(undefined)).toEqual({ pinned: [], excluded: [] });
    expect(sanitizeOverrides("nope")).toEqual({ pinned: [], excluded: [] });
    expect(sanitizeOverrides([])).toEqual({ pinned: [], excluded: [] });
    expect(sanitizeOverrides({ pinned: ["/a", 5, "", "/a"], excluded: "x" })).toEqual({
      pinned: ["/a"],
      excluded: [],
    });
  });

  it("toggles flip both ways", () => {
    let o = togglePin(EMPTY_OVERRIDES, "/wf/ash");
    expect(o.pinned).toEqual(["/wf/ash"]);
    o = togglePin(o, "/wf/ash");
    expect(o.pinned).toEqual([]);
    const e = toggleExclude(EMPTY_OVERRIDES, "/wf/ash");
    expect(e.excluded).toEqual(["/wf/ash"]);
    expect(toggleExclude(e, "/wf/ash").excluded).toEqual([]);
  });
});
