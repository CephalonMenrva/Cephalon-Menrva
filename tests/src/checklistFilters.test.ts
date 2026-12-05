// Pure helper tests (SPEC M4.2 filters; P2 prime/non-prime chips).

import { describe, expect, it } from "vitest";
import type { ChecklistEntry } from "../../shared/api";
import {
  PRIME_FILTER_OPTIONS,
  applyFilters,
  groupStats,
  missingParts,
  ownedPartCount,
  primeCounts,
  stageCounts,
  togglePrimeFilter,
} from "../../src/app/checklistFilters";

function entry(
  over: Partial<ChecklistEntry> & Pick<ChecklistEntry, "uniqueName" | "name">,
): ChecklistEntry {
  return {
    category: "warframe",
    type: "Warframe",
    isPrime: false,
    stage: "missing",
    level: 0,
    buildPrice: null,
    pinned: false,
    parts: [],
    craftRequires: [],
    icon: null,
    ...over,
  };
}

const ASH = entry({ uniqueName: "/wf/ash", name: "Ash", stage: "mastered" });
const ASH_PRIME = entry({ uniqueName: "/wf/ashprime", name: "Ash Prime", isPrime: true });
const MAG = entry({
  uniqueName: "/wf/mag",
  name: "Mag",
  parts: [
    { uniqueName: "/p/m1", name: "Mag Chassis", owned: true, icon: null },
    { uniqueName: "/p/m2", name: "Mag Systems", owned: false, icon: null },
  ],
});

describe("stageCounts", () => {
  it("counts stages with all = total", () => {
    expect(stageCounts([ASH, ASH_PRIME, MAG])).toEqual({
      all: 3,
      missing: 2,
      partial: 0,
      built: 0,
      mastered: 1,
    });
  });
});

describe("primeCounts (P2)", () => {
  it("splits prime vs non-prime over the given entries", () => {
    expect(primeCounts([ASH, ASH_PRIME])).toEqual({ all: 2, prime: 1, "non-prime": 1 });
    expect(primeCounts([])).toEqual({ all: 0, prime: 0, "non-prime": 0 });
    expect(primeCounts([ASH, MAG])).toEqual({ all: 2, prime: 0, "non-prime": 2 });
  });
});

describe("applyFilters", () => {
  const all = [ASH, ASH_PRIME, MAG];

  it("no filters -> everything, trimmed case-insensitive search", () => {
    expect(applyFilters(all, "  ", "all")).toHaveLength(3);
    expect(applyFilters(all, "ash", "all").map((e) => e.name)).toEqual(["Ash", "Ash Prime"]);
  });

  it("stage filter keeps its behavior; prime defaults to all", () => {
    expect(applyFilters(all, "", "mastered").map((e) => e.name)).toEqual(["Ash"]);
    expect(applyFilters(all, "", "all", "all").map((e) => e.name)).toEqual([
      "Ash",
      "Ash Prime",
      "Mag",
    ]);
  });

  it("prime filter shows only prime rows", () => {
    expect(applyFilters(all, "", "all", "prime").map((e) => e.name)).toEqual(["Ash Prime"]);
  });

  it("non-prime filter shows only non-prime rows", () => {
    expect(applyFilters(all, "", "all", "non-prime").map((e) => e.name)).toEqual(["Ash", "Mag"]);
  });

  it("prime and stage combine (AND)", () => {
    const masteredPrime = entry({
      uniqueName: "/wf/prime-m",
      name: "Mastered Prime",
      isPrime: true,
      stage: "mastered",
    });
    expect(
      applyFilters([...all, masteredPrime], "", "mastered", "prime").map((e) => e.name),
    ).toEqual(["Mastered Prime"]);
  });

  it("filters can combine to nothing", () => {
    expect(applyFilters([ASH_PRIME], "", "missing", "non-prime")).toEqual([]);
  });

  it("hideOwned drops built and mastered rows, keeps missing + partial", () => {
    const built = entry({ uniqueName: "/wf/built", name: "Built", stage: "built" });
    expect(
      applyFilters([ASH, ASH_PRIME, MAG, built], "", "all", "all", true).map((e) => e.name),
    ).toEqual(["Ash Prime", "Mag"]);
    // default off keeps everything
    expect(applyFilters([ASH, ASH_PRIME, MAG, built], "", "all", "all")).toHaveLength(4);
  });

  it("hideOwned combines with the prime filter (AND)", () => {
    const ownedPrime = entry({
      uniqueName: "/wf/prime-owned",
      name: "Owned Prime",
      isPrime: true,
      stage: "mastered",
    });
    expect(
      applyFilters([ASH, ASH_PRIME, MAG, ownedPrime], "", "all", "prime", true).map((e) => e.name),
    ).toEqual(["Ash Prime"]);
  });

  it("PRIME_FILTER_OPTIONS covers the two toggle chips (no All button)", () => {
    expect(PRIME_FILTER_OPTIONS).toEqual(["prime", "non-prime"]);
  });

  it("togglePrimeFilter: active chip toggles off, other chip switches", () => {
    expect(togglePrimeFilter("all", "prime")).toBe("prime");
    expect(togglePrimeFilter("prime", "prime")).toBe("all");
    expect(togglePrimeFilter("prime", "non-prime")).toBe("non-prime");
    expect(togglePrimeFilter("non-prime", "non-prime")).toBe("all");
    expect(togglePrimeFilter("all", "all")).toBe("all");
  });
});

describe("part helpers", () => {
  it("ownedPartCount + missingParts", () => {
    expect(ownedPartCount(MAG)).toBe(1);
    expect(missingParts(MAG).map((p) => p.name)).toEqual(["Mag Systems"]);
    expect(missingParts(ASH)).toEqual([]);
  });
});

describe("groupStats", () => {
  const byCategory = [
    {
      category: "warframe",
      total: 4,
      percent: 50,
      counts: { missing: 1, partial: 0, built: 1, mastered: 2 },
      prime: { total: 1, mastered: 0 },
    },
    {
      category: "primary",
      total: 6,
      percent: 0,
      counts: { missing: 6, partial: 0, built: 0, mastered: 0 },
      prime: { total: 2, mastered: 0 },
    },
  ];
  it("rolls categories up through a predicate", () => {
    expect(groupStats(byCategory, (c) => c === "warframe")).toEqual({
      total: 4,
      mastered: 2,
      percent: 50,
    });
  });
  it("no matching category -> zeros", () => {
    expect(groupStats(byCategory, () => false)).toEqual({ total: 0, mastered: 0, percent: 0 });
  });
});
