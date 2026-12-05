// Pure reverse-index helpers for the Parts view (P3).

import { describe, expect, it } from "vitest";
import type { ChecklistEntry } from "../../shared/api";
import { filterPartRows, indexParts } from "../../src/app/partIndex";

function entry(uniqueName: string, name: string, parts: ChecklistEntry["parts"]): ChecklistEntry {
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
    craftRequires: [],
    icon: null,
  };
}

function part(uniqueName: string, name: string, owned: boolean): ChecklistEntry["parts"][number] {
  return { uniqueName, name, owned, icon: null };
}

const ASH = entry("/wf/ash", "Ash", [
  part("/p/ash-c", "Ash Chassis", true),
  part("/p/ash-n", "Ash Neuroptics", false),
]);
const MAG = entry("/wf/mag", "Mag", [part("/p/ash-c", "Ash Chassis", true)]);
const NO_PARTS = entry("/w/ignis", "Ignis", []);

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
});

describe("filterPartRows", () => {
  const rows = indexParts([ASH, MAG]);

  it("empty query keeps everything", () => {
    expect(filterPartRows(rows, "  ", false)).toHaveLength(2);
  });

  it("matches part names case-insensitively", () => {
    expect(filterPartRows(rows, "neuro", false).map((r) => r.part.name)).toEqual([
      "Ash Neuroptics",
    ]);
  });

  it("matches consuming item names (the 'which weapons need this' search)", () => {
    expect(filterPartRows(rows, "mag", false).map((r) => r.part.name)).toEqual(["Ash Chassis"]);
  });

  it("missing-only drops owned parts and combines with the query", () => {
    expect(filterPartRows(rows, "", true).map((r) => r.part.uniqueName)).toEqual(["/p/ash-n"]);
    expect(filterPartRows(rows, "chassis", true)).toEqual([]);
  });
});
