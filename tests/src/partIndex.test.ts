// Pure reverse-index helpers for the Parts view (P3): parts + materials.

import { describe, expect, it } from "vitest";
import type { ChecklistEntry } from "../../shared/api";
import { filterPartRows, indexParts } from "../../src/app/partIndex";

function entry(
  uniqueName: string,
  name: string,
  parts: ChecklistEntry["parts"],
  craftRequires: ChecklistEntry["craftRequires"] = [],
): ChecklistEntry {
  return {
    uniqueName,
    name,
    category: "warframe",
    type: "Warframe",
    isPrime: false,
    stage: "missing",
    level: 0,
    buildPrice: null,
    pinned: false,
    parts,
    craftRequires,
    icon: null,
  };
}

function part(uniqueName: string, name: string, owned: boolean): ChecklistEntry["parts"][number] {
  return { uniqueName, name, owned, icon: null };
}

function craft(
  uniqueName: string,
  name: string,
  needed: number,
  have: number,
): ChecklistEntry["craftRequires"][number] {
  return { uniqueName, name, icon: null, needed, have };
}

const ASH = entry("/wf/ash", "Ash", [
  part("/p/ash-c", "Ash Chassis", true),
  part("/p/ash-n", "Ash Neuroptics", false),
]);
const MAG = entry("/wf/mag", "Mag", [part("/p/ash-c", "Ash Chassis", true)]);
const NO_PARTS = entry("/w/ignis", "Ignis", []);

// Recipe-heavy entries: own-blueprint tile, an ingredient that is also a
// tracked part of the same entry, and real materials.
const PRIME = entry(
  "/wf/ap",
  "Ash Prime",
  [part("/p/ash-c", "Ash Chassis", true)],
  [
    craft("/wf/ap", "Ash Prime", 1, 0), // own-blueprint tile -> skipped
    craft("/p/ash-c", "Ash Chassis", 1, 0), // already a part row -> skipped
    craft("/res/ferrite", "Ferrite", 1000, 250),
  ],
);
const WRAITH = entry(
  "/w/skana-wraith",
  "Skana Wraith",
  [],
  [
    craft("/w/skana", "Skana", 1, 0), // a material that is itself a checklist item
    craft("/res/ferrite", "Ferrite", 500, 250), // dedupes with PRIME's Ferrite
  ],
);

describe("indexParts", () => {
  it("dedupes parts across items and records every consumer", () => {
    const rows = indexParts([ASH, MAG, NO_PARTS]);
    expect(rows.map((r) => r.part.uniqueName)).toEqual(["/p/ash-c", "/p/ash-n"]);
    const chassis = rows.find((r) => r.part.uniqueName === "/p/ash-c")!;
    expect(chassis.consumers.map((c) => c.uniqueName)).toEqual(["/wf/ash", "/wf/mag"]);
  });

  it("sorts rows by part name and skips parts-less entries", () => {
    const rows = indexParts([ASH]);
    expect(rows.map((r) => r.part.name)).toEqual(["Ash Chassis", "Ash Neuroptics"]);
    expect(indexParts([NO_PARTS])).toEqual([]);
  });

  it("indexes materials from craftRequires, tagged, owned by the have count", () => {
    const rows = indexParts([PRIME]);
    expect(rows.map((r) => [r.part.uniqueName, r.kind])).toEqual([
      ["/p/ash-c", "part"],
      ["/res/ferrite", "material"],
    ]);
    const ferrite = rows.find((r) => r.part.uniqueName === "/res/ferrite")!;
    expect(ferrite.part.owned).toBe(true); // have 250 > 0
    expect(ferrite.consumers.map((c) => c.uniqueName)).toEqual(["/wf/ap"]);
  });

  it("skips own-blueprint tiles and ingredients already tracked as parts", () => {
    const rows = indexParts([PRIME]);
    expect(rows.some((r) => r.part.uniqueName === "/wf/ap")).toBe(false);
    expect(rows.filter((r) => r.part.uniqueName === "/p/ash-c")).toHaveLength(1);
  });

  it("dedupes materials across entries: one row, every consumer", () => {
    const rows = indexParts([PRIME, WRAITH]);
    expect(rows.map((r) => r.part.name)).toEqual(["Ash Chassis", "Ferrite", "Skana"]);
    const ferrite = rows.filter((r) => r.part.uniqueName === "/res/ferrite");
    expect(ferrite).toHaveLength(1);
    expect(ferrite[0].consumers.map((c) => c.uniqueName)).toEqual(["/wf/ap", "/w/skana-wraith"]);
  });
});

describe("filterPartRows", () => {
  const rows = indexParts([ASH, MAG]);

  it("empty query keeps everything", () => {
    expect(filterPartRows(rows, "  ", "all")).toHaveLength(2);
  });

  it("matches part names case-insensitively", () => {
    expect(filterPartRows(rows, "neuro", "all").map((r) => r.part.name)).toEqual([
      "Ash Neuroptics",
    ]);
  });

  it("matches consuming item names (the 'which weapons need this' search)", () => {
    expect(filterPartRows(rows, "mag", "all").map((r) => r.part.name)).toEqual(["Ash Chassis"]);
  });

  it("missing-only drops owned rows and combines with the query", () => {
    expect(filterPartRows(rows, "", "missing").map((r) => r.part.uniqueName)).toEqual(["/p/ash-n"]);
    expect(filterPartRows(rows, "chassis", "missing")).toEqual([]);
  });

  it("part/material filters select by kind; missing spans both kinds", () => {
    const mixed = indexParts([PRIME, WRAITH]);
    expect(filterPartRows(mixed, "", "part").map((r) => r.part.uniqueName)).toEqual(["/p/ash-c"]);
    expect(filterPartRows(mixed, "", "material").map((r) => r.part.uniqueName)).toEqual([
      "/res/ferrite",
      "/w/skana",
    ]);
    // Ferrite (have 250) and the chassis are owned; only Skana (have 0) is not.
    expect(filterPartRows(mixed, "", "missing").map((r) => r.part.uniqueName)).toEqual([
      "/w/skana",
    ]);
  });
});
