import { describe, expect, it } from "vitest";
import {
  computeCraftingUsage,
  deriveCraftingEdges,
  mapUsageToEntries,
  parseBundledUsageJson,
  sortUsageEdges,
  type WfcdUsageRow,
} from "../../main/crafting/usage";
import type { ItemDb, ItemDbEntry } from "../../main/data/itemDb/types";
import { buildDbNameIndex } from "../../main/crafting/wiki";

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

const DB: ItemDb = {
  schema: 1,
  builtAt: "2026-12-01T00:00:00Z",
  sources: {},
  entries: [
    entry("/w/cernos", "Cernos"),
    entry("/w/infcernos", "Mutalist Cernos"),
    entry("/w/bolto", "Bolto"),
    entry("/w/akbolto", "Akbolto"),
    entry("/w/dark", "Dark Split-Sword"),
  ],
};

const NOW = new Date("2026-12-04T12:00:00Z");

describe("mapUsageToEntries", () => {
  const index = buildDbNameIndex(DB.entries);

  it("maps pairs to uniqueName edges and reports unmapped names sorted", () => {
    const { edges, unmapped } = mapUsageToEntries(
      [
        { ingredient: "Cernos", count: 1, consumer: "Mutalist Cernos" },
        { ingredient: "ghost weapon", count: 1, consumer: "zeta ghost" },
        { ingredient: "cernos", count: 1, consumer: "Dark Split-Sword (Heavy Blade)" },
        // one-sided misses: each side of the unmapped diagnostics is hit alone
        { ingredient: "Bolto", count: 2, consumer: "Phantom Gun" },
        { ingredient: "Ghost Alloy", count: 1, consumer: "Cernos" },
      ],
      index,
    );
    expect(edges).toEqual([
      {
        ingredient: "/w/cernos",
        ingredientName: "Cernos",
        count: 1,
        consumer: "/w/infcernos",
        consumerName: "Mutalist Cernos",
      },
      {
        ingredient: "/w/cernos",
        ingredientName: "Cernos",
        count: 1,
        consumer: "/w/dark",
        consumerName: "Dark Split-Sword",
      },
    ]);
    expect(unmapped).toEqual(["Ghost Alloy", "Phantom Gun", "ghost weapon", "zeta ghost"]);
  });

  it("keeps the highest multiplicity for duplicate pairs", () => {
    const { edges } = mapUsageToEntries(
      [
        { ingredient: "Bolto", count: 2, consumer: "Akbolto" },
        { ingredient: "Bolto", count: 1, consumer: "Akbolto" }, // lower count: ignored
      ],
      index,
    );
    expect(edges).toHaveLength(1);
    expect(edges[0].count).toBe(2);
  });
});

describe("deriveCraftingEdges (bundled fallback)", () => {
  const rows: WfcdUsageRow[] = [
    {
      uniqueName: "/w/akbolto",
      name: "Akbolto",
      components: [
        { uniqueName: "/w/bolto", itemCount: 1 },
        { uniqueName: "/w/bolto", itemCount: 1 },
        { uniqueName: "/types/ore", itemCount: 250 }, // resource: not a weapon row
        { uniqueName: "/w/akboltoBlueprint", itemCount: 1 }, // not in the rows at all
      ],
    },
    {
      uniqueName: "/w/cernos",
      name: "Cernos",
      components: [{ uniqueName: "/w/cernosBarrelComponent", itemCount: 1 }], // *Component part
    },
    { uniqueName: "/w/bolto", name: "Bolto", components: [] },
    { name: "Nameless", components: [{ uniqueName: "/w/bolto" }] }, // no uniqueName
  ];

  it("derives weapon-as-component edges with multiplicity", () => {
    expect(deriveCraftingEdges(rows)).toEqual([
      {
        ingredient: "/w/bolto",
        ingredientName: "Bolto",
        count: 2,
        consumer: "/w/akbolto",
        consumerName: "Akbolto",
      },
    ]);
  });

  it("honours an explicit itemCount larger than the listing count", () => {
    const derived = deriveCraftingEdges([
      {
        uniqueName: "/w/x",
        name: "X",
        components: [{ uniqueName: "/w/bolto", itemCount: 3 }],
      },
      { uniqueName: "/w/bolto", name: "Bolto" },
    ]);
    expect(derived[0].count).toBe(3);
  });

  it("defaults a missing itemCount to one and does not double-count duplicate rows", () => {
    // component without itemCount; the same consumer row listed twice is
    // defensive data — the existing edge wins instead of accumulating
    const derived = deriveCraftingEdges([
      {
        uniqueName: "/w/akbolto",
        name: "Akbolto",
        components: [{ uniqueName: "/w/bolto" }],
      },
      {
        uniqueName: "/w/akbolto",
        name: "Akbolto",
        components: [{ uniqueName: "/w/bolto" }],
      },
      { uniqueName: "/w/bolto", name: "Bolto" },
    ]);
    expect(derived).toEqual([
      {
        ingredient: "/w/bolto",
        ingredientName: "Bolto",
        count: 1,
        consumer: "/w/akbolto",
        consumerName: "Akbolto",
      },
    ]);
  });

  it("sorts edges by ingredient then consumer name", () => {
    const derived = deriveCraftingEdges([
      {
        uniqueName: "/w/akbolto",
        name: "Akbolto",
        components: [
          { uniqueName: "/w/cernos", itemCount: 1 },
          { uniqueName: "/w/bolto", itemCount: 1 },
        ],
      },
      { uniqueName: "/w/bolto", name: "Bolto" },
      { uniqueName: "/w/cernos", name: "Cernos" },
    ]);
    expect(derived.map((e) => e.ingredientName)).toEqual(["Bolto", "Cernos"]);
  });
});

describe("parseBundledUsageJson", () => {
  const VALID = JSON.stringify({
    schema: 1,
    builtAt: "2026-12-01T00:00:00Z",
    source: "@wfcd/items@1.0.0",
    edges: [
      {
        ingredient: "/w/b",
        ingredientName: "B",
        count: 2,
        consumer: "/w/a",
        consumerName: "A",
      },
    ],
  });

  it("accepts a well-formed file", () => {
    expect(parseBundledUsageJson(VALID)).toEqual({
      schema: 1,
      builtAt: "2026-12-01T00:00:00Z",
      source: "@wfcd/items@1.0.0",
      edges: [
        { ingredient: "/w/b", ingredientName: "B", count: 2, consumer: "/w/a", consumerName: "A" },
      ],
    });
  });

  it("drops malformed edge rows instead of failing the file", () => {
    const parsed = parseBundledUsageJson(
      JSON.stringify({
        edges: [
          null,
          {
            ingredient: "/w/b",
            ingredientName: "B",
            count: 0,
            consumer: "/w/a",
            consumerName: "A",
          },
          { ingredient: "/w/b", ingredientName: "B", count: 1 }, // missing consumer
          { ingredient: 7, ingredientName: "B", count: 1, consumer: "/w/a", consumerName: "A" },
        ],
      }),
    );
    expect(parsed.edges).toEqual([]);
    expect(parsed.schema).toBe(0);
  });

  it("throws on structurally wrong payloads", () => {
    expect(() => parseBundledUsageJson("[]")).toThrow(/edges array/);
    expect(() => parseBundledUsageJson("{}")).toThrow(/edges array/);
    expect(() => parseBundledUsageJson("{broken")).toThrow();
  });
});

describe("sortUsageEdges", () => {
  it("does not mutate the input", () => {
    const edges = [
      { ingredient: "/2", ingredientName: "B", count: 1, consumer: "/1", consumerName: "A" },
      { ingredient: "/1", ingredientName: "A", count: 1, consumer: "/2", consumerName: "B" },
    ];
    const sorted = sortUsageEdges(edges);
    expect(sorted[0].ingredientName).toBe("A");
    expect(edges[0].ingredientName).toBe("B");
  });

  it("breaks ingredient-name ties on the consumer name", () => {
    const sorted = sortUsageEdges([
      { ingredient: "/z", ingredientName: "A", count: 1, consumer: "/z", consumerName: "Zed" },
      { ingredient: "/a", ingredientName: "A", count: 1, consumer: "/a", consumerName: "Alpha" },
    ]);
    expect(sorted.map((e) => e.consumerName)).toEqual(["Alpha", "Zed"]);
  });
});

describe("computeCraftingUsage", () => {
  const BUNDLED = JSON.stringify({ schema: 1, edges: [] });
  const deps = (over: Partial<Parameters<typeof computeCraftingUsage>[0]> = {}) => ({
    getItemDb: async () => DB,
    fetchWikiText: async () => "* {{Weapon|Cernos}} → {{Weapon|Mutalist Cernos}}",
    readBundledText: async () => BUNDLED,
    now: () => NOW,
    ...over,
  });

  it("prefers the live wiki and reports unmapped names", async () => {
    const usage = await computeCraftingUsage(
      deps({
        fetchWikiText: async () =>
          [
            "* {{Weapon|Cernos}} → {{Weapon|Mutalist Cernos}}",
            "* {{Weapon|Ghost}} → {{Weapon|Phantom}}",
          ].join("\n"),
      }),
    );
    expect(usage.source).toBe("wiki");
    expect(usage.generatedAt).toBe(NOW.toISOString());
    expect(usage.edges).toHaveLength(1);
    expect(usage.unmapped).toEqual(["Ghost", "Phantom"]);
  });

  it("falls back to the bundled file when the fetch fails", async () => {
    const usage = await computeCraftingUsage(
      deps({ fetchWikiText: async () => Promise.reject(new Error("offline")) }),
    );
    expect(usage.source).toBe("bundled");
    expect(usage.unmapped).toEqual([]);
  });

  it("falls back when the page has no usage lines", async () => {
    const usage = await computeCraftingUsage(deps({ fetchWikiText: async () => "# Moved\n" }));
    expect(usage.source).toBe("bundled");
  });

  it("falls back when no wiki name matches the item DB", async () => {
    const usage = await computeCraftingUsage(
      deps({ fetchWikiText: async () => "* {{Weapon|Ghost}} → {{Weapon|Phantom}}" }),
    );
    expect(usage.source).toBe("bundled");
  });

  it("a broken bundled fallback rejects the whole call", async () => {
    await expect(
      computeCraftingUsage(
        deps({
          fetchWikiText: async () => Promise.reject(new Error("offline")),
          readBundledText: async () => "{broken",
        }),
      ),
    ).rejects.toThrow();
  });

  it("an item DB failure is fatal (no fallback can map names)", async () => {
    await expect(
      computeCraftingUsage(deps({ getItemDb: async () => Promise.reject(new Error("no db")) })),
    ).rejects.toThrow("no db");
  });
});
