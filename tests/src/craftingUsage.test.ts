import { describe, expect, it } from "vitest";
import type { ChecklistEntry, CraftingUsage } from "../../shared/api";
import { indexIngredientConsumers } from "../../src/app/craftingUsage";

function entry(uniqueName: string, stage: ChecklistEntry["stage"]): ChecklistEntry {
  return {
    uniqueName,
    name: uniqueName,
    category: "primary",
    type: "Rifle",
    isPrime: false,
    stage,
    level: 0,
    buildPrice: null,
    pinned: false,
    parts: [],
    craftRequires: [],
  };
}

const ENTRIES: ChecklistEntry[] = [
  entry("/w/bolto", "missing"),
  entry("/w/akbolto", "built"),
  entry("/w/cernos", "mastered"),
  entry("/w/infcernos", "missing"),
  entry("/w/somator", "missing"),
];

const USAGE: CraftingUsage = {
  source: "bundled",
  generatedAt: "2026-12-04T00:00:00Z",
  unmapped: [],
  edges: [
    {
      ingredient: "/w/bolto",
      ingredientName: "Bolto",
      count: 2,
      consumer: "/w/akbolto",
      consumerName: "Akbolto",
    },
    {
      ingredient: "/w/bolto",
      ingredientName: "Bolto",
      count: 1,
      consumer: "/w/somator",
      consumerName: "Somator",
    },
    {
      ingredient: "/w/cernos",
      ingredientName: "Cernos",
      count: 1,
      consumer: "/w/infcernos",
      consumerName: "Mutalist Cernos",
    },
    {
      ingredient: "/w/unknown",
      ingredientName: "Ghost",
      count: 1,
      consumer: "/w/akbolto",
      consumerName: "Akbolto",
    },
  ],
};

describe("indexIngredientConsumers (M6.8)", () => {
  it("maps ingredients to their consuming weapons with live stages", () => {
    const index = indexIngredientConsumers(USAGE, ENTRIES);
    // Bolto has two consumers on the checklist; both are listed in edge order
    expect(index.get("/w/bolto")).toEqual([
      { uniqueName: "/w/akbolto", name: "/w/akbolto", stage: "built" },
      { uniqueName: "/w/somator", name: "/w/somator", stage: "missing" },
    ]);
    expect(index.get("/w/cernos")).toEqual([
      { uniqueName: "/w/infcernos", name: "/w/infcernos", stage: "missing" },
    ]);
    expect(index.has("/w/unknown")).toBe(false); // ingredient not on the checklist
  });

  it("skips consumers that are not on the checklist (excluded/unmasterable)", () => {
    const usage: CraftingUsage = {
      ...USAGE,
      edges: [
        {
          ingredient: "/w/bolto",
          ingredientName: "Bolto",
          count: 2,
          consumer: "/w/gone", // not in ENTRIES
          consumerName: "Gone",
        },
      ],
    };
    expect(indexIngredientConsumers(usage, ENTRIES).size).toBe(0);
  });

  it("no usage payload -> empty index", () => {
    expect(indexIngredientConsumers(null, ENTRIES).size).toBe(0);
  });
});
