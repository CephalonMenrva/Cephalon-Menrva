import { describe, expect, it } from "vitest";
import {
  buildRelicView,
  filterRelicEntries,
  neededRewardKeys,
  ownedRewardKeys,
  relicArtIcon,
  relicOwnership,
  type RelicOwnership,
} from "../../main/relics/engine";
import type { RelicTable, RelicVariant } from "../../main/data/relicData";
import type { ChecklistEntry } from "../../main/completion/types";
import type { NormalizedInventory } from "../../main/inventory/types";

const tables: RelicTable[] = [
  {
    id: "Axi A1",
    tier: "Axi",
    table: "A1",
    variants: [
      { state: "Exceptional", uniqueName: "/n/AxiA1b", icon: "/art/E.png" },
      { state: "Intact", uniqueName: "/n/AxiA1s", icon: "/art/I.png" },
      { state: "Flawless", uniqueName: "/n/AxiA1g", icon: "/art/F.png" },
      { state: "Radiant", uniqueName: "/n/AxiA1p", icon: "/art/R.png" },
    ],
    rewards: [
      {
        itemName: "Ash Prime Neuroptics",
        key: "ash prime neuroptics",
        rarity: "Rare",
        chance: 12,
        chances: {},
      },
      {
        itemName: "Braton Prime Stock",
        key: "braton prime stock",
        rarity: "Uncommon",
        chance: 25,
        chances: {},
      },
    ],
  },
  {
    id: "Lith M1",
    tier: "Lith",
    table: "M1",
    variants: [], // no PEP variants -> ownership all zero
    rewards: [
      {
        itemName: "Valkyr Prime Systems",
        key: "valkyr prime systems",
        rarity: "Rare",
        chance: 12,
        chances: {},
      },
    ],
  },
  {
    id: "Lith B2",
    tier: "Lith",
    table: "B2",
    variants: [{ state: "Intact", uniqueName: "/n/LithB2s", icon: "/art/B2.png" }],
    rewards: [
      {
        itemName: "Braton Prime Stock",
        key: "braton prime stock",
        rarity: "Uncommon",
        chance: 25,
        chances: {},
      },
    ], // already owned -> helps 0
  },
];

const entry = (
  over: Partial<ChecklistEntry> & Pick<ChecklistEntry, "name" | "stage">,
): ChecklistEntry => ({
  uniqueName: `/u/${over.name}`,
  category: "warframe",
  type: "Warframe",
  isPrime: false,
  level: 0,
  buildPrice: null,
  pinned: false,
  parts: [],
  craftRequires: [],
  ...over,
});

const checklist: ChecklistEntry[] = [
  entry({
    name: "Ash Prime",
    stage: "partial",
    parts: [
      { uniqueName: "/p/neuro", name: "Ash Prime Neuroptics", owned: false, icon: null },
      { uniqueName: "/p/chassis", name: "Ash Prime Chassis", owned: true, icon: null },
    ],
  }),
  entry({
    name: "Braton Prime",
    stage: "partial",
    parts: [
      { uniqueName: "/p/stock", name: "Braton Prime Stock", owned: true, icon: null }, // already have it
    ],
  }),
  entry({
    name: "Valkyr Prime",
    stage: "mastered",
    // Real checklists keep the parts of mastered items (blueprints are never
    // consumed) — mastered rows still count as "already have" for relics.
    parts: [{ uniqueName: "/p/vs", name: "Valkyr Prime Systems", owned: true, icon: null }],
  }),
  entry({
    name: "Wukong Prime",
    stage: "built",
    parts: [{ uniqueName: "/p/w1", name: "Wukong Prime Systems", owned: true, icon: null }],
  }),
  entry({ name: "Gara Prime", stage: "missing" }), // single-piece: blueprint needed
  entry({ name: "Nikana Prime", stage: "built" }), // single-piece, built: blueprint not needed
];

const inv: NormalizedInventory = {
  fetchedAt: "2026-12-03T00:00:00Z",
  accountId: "acc",
  entries: new Map([
    ["/n/AxiA1s", { count: 3, level: 0, mastered: false }],
    ["/n/AxiA1b", { count: 1, level: 0, mastered: false }],
    ["/n/AxiA1g", { count: 0, level: 0, mastered: false }], // zero-count owned variant
    ["/n/LithB2s", { count: 2, level: 0, mastered: false }],
  ]),
  rawPath: "test",
};

describe("neededRewardKeys", () => {
  it("collects unowned part names, single-piece missing blueprints; skips mastered/built/owned", () => {
    const need = neededRewardKeys(checklist);
    expect(need.has("ash prime neuroptics")).toBe(true);
    expect(need.has("ash prime chassis")).toBe(false); // owned part
    expect(need.has("braton prime stock")).toBe(false); // owned part
    expect(need.has("valkyr prime systems")).toBe(false); // mastered
    expect(need.has("gara prime")).toBe(true); // missing single-piece
    expect(need.has("nikana prime")).toBe(false); // built single-piece
  });
});

describe("ownedRewardKeys", () => {
  it("everything the checklist knows minus what is still needed", () => {
    const have = ownedRewardKeys(checklist);
    expect(have.has("ash prime chassis")).toBe(true); // owned part
    expect(have.has("ash prime neuroptics")).toBe(false); // still needed
    expect(have.has("valkyr prime systems")).toBe(true); // mastered item's part
    expect(have.has("wukong prime systems")).toBe(true); // built item's part
    expect(have.has("nikana prime")).toBe(true); // built single-piece
    expect(have.has("gara prime")).toBe(false); // missing single-piece
    expect(have.has("unknown thing")).toBe(false); // not in the checklist
  });
});

describe("relicOwnership", () => {
  it("sums inventory counts across the four states", () => {
    const own = relicOwnership(tables[0], inv);
    expect(own).toEqual({
      states: { Exceptional: 1, Intact: 3, Flawless: 0, Radiant: 0 },
      total: 4,
      anyOwned: true,
    });
  });

  it("no variants / no inventory -> all zeros", () => {
    expect(relicOwnership(tables[1], inv)).toEqual({ states: {}, total: 0, anyOwned: false });
    expect(relicOwnership(tables[0], null).total).toBe(0);
  });
});

describe("buildRelicView", () => {
  it("marks helps, tier stats and headline counts", () => {
    const view = buildRelicView(tables, inv, checklist);
    expect(view.hasInventory).toBe(true);
    expect(view.totalTables).toBe(3);
    expect(view.ownedTables).toBe(2);
    expect(view.neededTables).toBe(1); // only Axi A1 drops a needed reward
    expect(view.entries[0].helps.map((h) => h.itemName)).toEqual(["Ash Prime Neuroptics"]);
    expect(view.entries[1].helps).toEqual([]);
    expect(view.entries[2].own.anyOwned).toBe(true); // Lith B2 owned but not needed
    expect(view.entries.every((e) => e.pinnedRelated)).toBe(false); // nothing pinned
    // best-owned art: Axi A1 owns Intact+Exceptional -> Intact outranks it; Lith B2 -> its Intact art
    expect(view.entries[0].icon).toBe("/art/I.png");
    expect(view.entries[2].icon).toBe("/art/B2.png");
    expect(view.byTier).toEqual([
      { tier: "Axi", total: 1, owned: 1 },
      { tier: "Lith", total: 2, owned: 1 },
    ]);
  });

  it("rewards list every drop with the owned flag; needed sorts first", () => {
    const view = buildRelicView(tables, inv, checklist);
    // Axi A1: the needed part leads, the owned stock follows (alphabetical here anyway).
    expect(view.entries[0].rewards.map((r) => [r.itemName, r.owned])).toEqual([
      ["Ash Prime Neuroptics", false],
      ["Braton Prime Stock", true],
    ]);
    // Mastered Valkyr: the systems part counts as already have.
    expect(view.entries[1].rewards.map((r) => [r.itemName, r.owned])).toEqual([
      ["Valkyr Prime Systems", true],
    ]);
    // Owned-only table: nothing needed, everything already have.
    expect(view.entries[2].rewards.map((r) => [r.itemName, r.owned])).toEqual([
      ["Braton Prime Stock", true],
    ]);
  });

  it("needed-first ordering beats alphabetical within the full list", () => {
    const sortTable: RelicTable = {
      id: "Test S1",
      tier: "Test",
      table: "S1",
      variants: [],
      rewards: [
        { itemName: "Aaa Owned", key: "aaa owned", rarity: null, chance: null, chances: {} },
        { itemName: "Zzz Wanted", key: "zzz wanted", rarity: null, chance: null, chances: {} },
      ],
    };
    const local: ChecklistEntry[] = [
      entry({ name: "Aaa Owned", stage: "mastered" }),
      entry({ name: "Zzz Wanted", stage: "missing" }),
    ];
    const view = buildRelicView([sortTable], null, local);
    expect(view.entries[0].rewards.map((r) => [r.itemName, r.owned])).toEqual([
      ["Zzz Wanted", false],
      ["Aaa Owned", true],
    ]);
  });

  it("no inventory -> hasInventory false, nothing owned", () => {
    const view = buildRelicView(tables, null, checklist);
    expect(view.hasInventory).toBe(false);
    expect(view.ownedTables).toBe(0);
    // unowned tables show the standard Intact art; variant-less tables none
    expect(view.entries[0].icon).toBe("/art/I.png");
    expect(view.entries[1].icon).toBeNull();
  });

  it("flags relics that can still drop a pinned item's part", () => {
    const pinned = checklist.map((e) => (e.name === "Ash Prime" ? { ...e, pinned: true } : e));
    const view = buildRelicView(tables, inv, pinned);
    // Axi A1 drops the still-needed Ash Prime Neuroptics of a pinned item.
    expect(view.entries[0].pinnedRelated).toBe(true);
    // Lith M1 needs nothing; Lith B2's only drop is already owned.
    expect(view.entries[1].pinnedRelated).toBe(false);
    expect(view.entries[2].pinnedRelated).toBe(false);
    // A pinned item whose parts are all owned never flags anything.
    const masteredPin = checklist.map((e) =>
      e.name === "Braton Prime" ? { ...e, pinned: true } : e,
    );
    expect(buildRelicView(tables, inv, masteredPin).entries[0].pinnedRelated).toBe(false);
  });
});

describe("relicArtIcon", () => {
  const iconTable = (variants: RelicVariant[]): RelicTable => ({
    id: "T T1",
    tier: "T",
    table: "T1",
    variants,
    rewards: [],
  });
  const ownOf = (states: Record<string, number>): RelicOwnership => {
    const total = Object.values(states).reduce((a, b) => a + b, 0);
    return { states, total, anyOwned: total > 0 };
  };
  const full: RelicVariant[] = [
    { state: "Exceptional", uniqueName: "/e", icon: "/art/E.png" },
    { state: "Intact", uniqueName: "/i", icon: "/art/I.png" },
    { state: "Flawless", uniqueName: "/f", icon: "/art/F.png" },
    { state: "Radiant", uniqueName: "/r", icon: "/art/R.png" },
  ];

  it("best-owned quality wins", () => {
    expect(relicArtIcon(iconTable(full), ownOf({ Radiant: 1, Flawless: 2 }))).toBe("/art/R.png");
    expect(relicArtIcon(iconTable(full), ownOf({ Exceptional: 5 }))).toBe("/art/E.png");
  });

  it("nothing owned -> standard Intact art", () => {
    expect(relicArtIcon(iconTable(full), ownOf({}))).toBe("/art/I.png");
  });

  it("owned state without art falls through to the Intact art", () => {
    const noArt = full.map((v) => (v.state === "Exceptional" ? { ...v, icon: null } : v));
    expect(relicArtIcon(iconTable(noArt), ownOf({ Exceptional: 1 }))).toBe("/art/I.png");
  });

  it("owned state missing from the variant list entirely still falls through", () => {
    const two: RelicVariant[] = [
      { state: "Exceptional", uniqueName: "/e", icon: "/art/E.png" },
      { state: "Intact", uniqueName: "/i", icon: "/art/I.png" },
    ];
    expect(relicArtIcon(iconTable(two), ownOf({ Radiant: 1 }))).toBe("/art/I.png");
  });

  it("last resort: any variant art when the table has no Intact variant", () => {
    const odd: RelicVariant[] = [
      { state: "Exceptional", uniqueName: "/e", icon: null },
      { state: "Radiant", uniqueName: "/r", icon: "/art/R.png" },
    ];
    expect(relicArtIcon(iconTable(odd), ownOf({}))).toBe("/art/R.png");
  });

  it("no variants / no art anywhere -> null", () => {
    expect(relicArtIcon(iconTable([]), ownOf({}))).toBeNull();
    const blank: RelicVariant[] = [{ state: "Intact", uniqueName: "/i", icon: null }];
    expect(relicArtIcon(iconTable(blank), ownOf({}))).toBeNull();
  });
});

describe("filterRelicEntries", () => {
  const view = buildRelicView(tables, inv, checklist);
  const e0 = view.entries[0];
  const e1 = view.entries[1];
  const e2 = view.entries[2];

  it("all keeps every table, sorted needed-first then owned-count", () => {
    // e2 ties e1 on helps (0) but owns more copies -> beats e1 on the total tie-break
    expect(filterRelicEntries([e1, e2, e0], "all").map((e) => e.id)).toEqual([
      "Axi A1",
      "Lith B2",
      "Lith M1",
    ]);
  });
  it("owned / needed / missing partitions", () => {
    expect(filterRelicEntries([e0, e1, e2], "owned").map((e) => e.id)).toEqual([
      "Axi A1",
      "Lith B2",
    ]);
    expect(filterRelicEntries([e0, e1, e2], "needed").map((e) => e.id)).toEqual(["Axi A1"]);
    expect(filterRelicEntries([e0, e1, e2], "missing").map((e) => e.id)).toEqual(["Lith M1"]);
  });
});
