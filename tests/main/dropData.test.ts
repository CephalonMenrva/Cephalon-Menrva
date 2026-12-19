import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  bestFarmSources,
  flattenDropData,
  indexDropRows,
  normalizeItemKey,
  type DropRow,
  type RawDropData,
} from "../../main/data/dropData";

const fixture = <T>(p: string): T =>
  JSON.parse(readFileSync(path.join(process.cwd(), "tests", "fixtures", p), "utf8")) as T;

describe("normalizeItemKey", () => {
  it("strips Blueprint/Component suffixes and punctuation, collapses space", () => {
    expect(normalizeItemKey("Ash Prime Chassis Blueprint")).toBe("ash prime chassis");
    expect(normalizeItemKey("Ash Systems Component")).toBe("ash systems");
    expect(normalizeItemKey("Baro Ki'Teer  Blade  Blueprint")).toBe("baro ki teer blade");
    expect(normalizeItemKey("Mk1-Furis")).toBe("mk1 furis");
  });
});

describe("flattenDropData — golden drops fixture", () => {
  const rows = flattenDropData(fixture<RawDropData>("drops/all-sample.json"));

  it("produces rows from every whitelisted table in the sample", () => {
    const sources = new Set(rows.map((r) => r.source));
    expect([...sources].sort()).toEqual(
      ["bounty", "enemyBlueprint", "mission", "relic", "sortie", "transient", "key"].sort(),
    );
  });

  it("mission row keeps node/mode/rotation", () => {
    const r = rows.find((x) => x.source === "mission" && x.rotation === "A")!;
    expect(r.place).toBe("Apollodorus");
    expect(r.gameMode).toBe("Survival");
    expect(r.key).toBe(normalizeItemKey(r.itemName));
  });

  it("relic row keeps tier/name/state in place", () => {
    const r = rows.find((x) => x.source === "relic")!;
    expect(r.place).toBe("Axi B1 (Intact)");
    expect(r.relicTier).toBe("Axi");
    expect(r.chance).toBe(2);
  });
});

const raw: RawDropData = {
  missionRewards: {
    Mercury: {
      Apollodorus: {
        gameMode: "Survival",
        rewards: {
          A: [
            { itemName: "Ash Prime Chassis", rarity: "Rare", chance: 12.5 },
            { rarity: "Common" } as never, // no itemName -> skipped
          ],
          B: [{ itemName: "Ash Chassis" }], // no rarity/chance
          D: [{ itemName: "ignored rotation D" }], // not A/B/C -> ignored
        },
      },
      NoRewards: {}, // rewards missing entirely
      NoMode: { rewards: { A: [{ itemName: "No Mode Drop" }] } }, // gameMode fallback
    },
  },
  relics: [
    {
      tier: "Axi",
      relicName: "B1",
      state: "Intact",
      rewards: [
        { itemName: "Ash Prime Systems", rarity: "Rare", chance: 2 },
        { itemName: "" } as never, // skipped
      ],
    },
    { rewards: [{ itemName: "Stateless Relic Drop" }] }, // tier/name/state fallbacks
  ],
  blueprintLocations: [
    {
      itemName: "Ash Dagger",
      enemies: [{ enemyName: "Csari Cadet", chance: 20 }, { chance: "x" } as never],
    },
    { itemName: "NoEnemies" }, // enemies missing
    { enemies: [{ itemName: "x" }] } as never, // itemName missing -> skipped
  ],
  sortieRewards: [
    { itemName: "Ash Blade", rarity: "Rare", chance: 25 },
    { itemName: "Sortie Bare" }, // no rarity/chance
    { rarity: "Common" } as never,
  ],
  keyRewards: [
    {
      keyName: "Ash Mission",
      rewards: {
        A: [{ itemName: "Ash Neuroptics", rarity: "Uncommon", chance: 30 }, { itemName: "" }],
      },
    },
    { rewards: [{ itemName: "Orphan Reward" }] }, // keyName fallback, array shape
  ],
  cetusBountyRewards: [
    {
      // Upstream ships the level as a display string, not a number.
      bountyLevel: "Level 4 - 8 Cetus Bounty",
      rewards: { A: [{ itemName: "Ash Cetus Drop", rarity: "Rare", chance: 9 }, { itemName: "" }] },
    },
    { rewards: [{ itemName: "Levelless Bounty" }] }, // bountyLevel fallback, array shape
  ],
  solarisBountyRewards: [{ rewards: {} }], // present but empty
  deimosRewards: [
    {
      bountyLevel: "Level  25 - 30 Cambion Drift Bounty", // upstream double space
      rewards: { A: [{ itemName: "Deimos Maramte", rarity: "Uncommon", chance: 12 }] },
    },
  ],
  transientRewards: [
    {
      objectiveName: "Alad V",
      rewards: [
        { itemName: "Ash Transient", chance: 5, rotation: "A" },
        { itemName: "Bad Rotation Drop", rotation: "D" },
        { itemName: "" },
      ],
    },
    { rewards: [{ itemName: "Nameless Objective Drop" }] }, // objectiveName fallback
  ],
};

describe("flattenDropData — branch fallbacks & skips", () => {
  it("empty input flattens to no rows", () => {
    expect(flattenDropData({})).toEqual([]);
  });

  const rows = flattenDropData(raw);
  const byName = (n: string) => rows.find((r) => r.itemName === n);

  it("mission: skips itemName-less rows, keeps null fallbacks, ignores D rotation", () => {
    const a = byName("Ash Prime Chassis")!;
    expect(a).toMatchObject({
      source: "mission",
      place: "Apollodorus",
      rotation: "A",
      chance: 12.5,
    });
    const b = byName("Ash Chassis")!;
    expect(b).toMatchObject({ rarity: null, chance: null, rotation: "B" });
    expect(byName("ignored rotation D")).toBeUndefined();
    expect(rows.some((r) => r.itemName === "")).toBe(false);
  });

  it("relic: fallback tier/name/state render as '? ? (Intact)'", () => {
    const r = byName("Stateless Relic Drop")!;
    expect(r.place).toBe("? ? (Intact)");
    expect(r.relicTier).toBeNull();
    expect(r.chance).toBeNull();
  });

  it("enemyBlueprint: one row per enemy, missing enemy name -> 'enemy', bad chance -> null", () => {
    const cadet = byName("Ash Dagger")!;
    expect(cadet).toMatchObject({
      source: "enemyBlueprint",
      place: "Csari Cadet",
      enemyName: "Csari Cadet",
      chance: 20,
      rarity: "Uncommon",
    });
    const anon = rows.find((r) => r.itemName === "Ash Dagger" && r.enemyName === null)!;
    expect(anon.place).toBe("enemy");
    expect(anon.chance).toBeNull();
    expect(byName("NoEnemies")).toBeUndefined(); // no enemies -> no rows
  });

  it("keys, bounties and transient rewards build places from their labels", () => {
    expect(byName("Ash Neuroptics")!).toMatchObject({ place: "Ash Mission Key", rotation: "A" });
    expect(byName("Orphan Reward")!.place).toBe("? Key");
    expect(byName("Ash Cetus Drop")!.place).toBe(
      "Plains of Eidolon Bounty Level 4 - 8 Cetus Bounty",
    );
    expect(byName("Levelless Bounty")!.place).toBe("Plains of Eidolon Bounty ?");
    expect(byName("Deimos Maramte")!).toMatchObject({
      place: "Deimos Bounty Level 25 - 30 Cambion Drift Bounty", // spaces collapsed
      rotation: "A",
    });
    // Regression (2026-12-18): the old "L" prefix in front of the string
    // level rendered every bounty place as "… Bounty LLevel 5 - 15 …".
    expect(rows.some((r) => r.place.includes("LLevel"))).toBe(false);
    expect(byName("Ash Transient")!.place).toBe("Alad V");
    expect(byName("Ash Transient")!.rotation).toBe("A");
    expect(byName("Bad Rotation Drop")!.rotation).toBeNull(); // inline rotation "D" ignored
    expect(byName("Nameless Objective Drop")!.place).toBe("event");
  });
});

describe("indexDropRows + bestFarmSources ranking", () => {
  const mk = (p: Partial<DropRow> & Pick<DropRow, "itemName">): DropRow => ({
    key: normalizeItemKey(p.itemName),
    rarity: null,
    chance: null,
    rotation: null,
    place: p.itemName,
    gameMode: null,
    enemyName: null,
    relicTier: null,
    relicName: null,
    source: "mission",
    ...p,
  });

  const index = indexDropRows([
    mk({ itemName: "X", place: "slow-A", rotation: "A", chance: 10, gameMode: "Survival" }),
    mk({ itemName: "X", place: "fast-A", rotation: "A", chance: 10, gameMode: "Exterminate" }),
    mk({ itemName: "X", place: "lucky-B", rotation: "B", chance: 40 }),
    mk({ itemName: "X", place: "nored-A", chance: 99 }), // no rotation (relic-style)
    mk({ itemName: "X", place: "no-chance", rotation: "C" }), // null chance ranks last
    mk({ itemName: "Solo", place: "only spot", rotation: "C", chance: 1 }),
  ]);

  it("groups rows by key", () => {
    expect(index.get("x")).toHaveLength(5);
    expect(index.get("nope")).toBeUndefined();
  });

  it("ranks rotation > chance > mission duration proxy, honours limit, tolerant lookup", () => {
    const best = bestFarmSources(index, "X!!", 3);
    expect(best.map((r) => r.place)).toEqual(["fast-A", "slow-A", "lucky-B"]);
    expect(bestFarmSources(index, "solo")).toHaveLength(1);
  });

  it("unknown item returns []", () => {
    expect(bestFarmSources(index, "Ash Prime Chassis")).toEqual([]);
  });

  it("applies alias overrides before the lookup", () => {
    expect(bestFarmSources(index, "Wukong Lookalike", 3, { "wukong lookalike": "solo" })).toEqual([
      expect.objectContaining({ place: "only spot" }),
    ]);
  });
});
