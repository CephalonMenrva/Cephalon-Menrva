import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  InventoryParseError,
  MASTERY_LEVEL,
  MASTERY_XP_PER_RANK,
  normalizeInventory,
  parseInventoryJson,
} from "../../main/inventory/normalize";
import { deserializeInventory, serializeInventory } from "../../main/inventory/types";

const sampleText = readFileSync(
  path.join(process.cwd(), "tests", "fixtures", "inventory", "inventory-sample.json"),
  "utf8",
);
const groupedText = readFileSync(
  path.join(process.cwd(), "tests", "fixtures", "inventory", "inventory-grouped-sample.json"),
  "utf8",
);
const grouped: Record<string, unknown> = JSON.parse(groupedText);

// Captured live response (npm run inventory:capture with the game running);
// the suite self-skips until the capture exists.
const livePath = path.join(
  process.cwd(),
  "tests",
  "fixtures",
  "inventory",
  "inventory-live-response.json",
);
const liveSuite = existsSync(livePath) ? describe : describe.skip;

describe("parseInventoryJson — senpai-era format", () => {
  it("accepts a senpai-style inventory.json fixture", () => {
    const raw = parseInventoryJson(sampleText);
    expect(raw.Inventory).toHaveLength(9);
    expect(raw.ItemLevels).toHaveLength(6);
  });

  it("rejects invalid JSON, non-objects and empty shapes", () => {
    expect(() => parseInventoryJson("{oops")).toThrow(InventoryParseError);
    expect(() => parseInventoryJson("[]")).toThrow(/not an object/);
    expect(() => parseInventoryJson("42")).toThrow(/not an object/);
    expect(() => parseInventoryJson('{"foo":1}')).toThrow(/no inventory shape/);
  });
});

describe("parseInventoryJson — current grouped format", () => {
  it("accepts a bare grouped payload", () => {
    const raw = parseInventoryJson(groupedText);
    expect(Array.isArray(raw.Suits)).toBe(true);
    expect(Array.isArray(raw.MiscItems)).toBe(true);
  });

  it("unwraps string and object envelopes at any depth", () => {
    const stringWrapped = parseInventoryJson(JSON.stringify({ InventoryJson: groupedText }));
    expect(normalizeInventory(stringWrapped, { fetchedAt: "x" }).entries.size).toBe(9);
    const objectWrapped = parseInventoryJson(JSON.stringify({ data: grouped }));
    expect(normalizeInventory(objectWrapped, { fetchedAt: "x" }).entries.size).toBe(9);
    const doubleWrapped = parseInventoryJson(
      JSON.stringify({ payload: JSON.stringify({ InventoryJson: groupedText }) }),
    );
    expect(normalizeInventory(doubleWrapped, { fetchedAt: "x" }).entries.size).toBe(9);
  });

  it("rejects envelopes that never reach an inventory shape", () => {
    // bounded depth: four nested envelopes still hide no shape
    expect(() =>
      parseInventoryJson(JSON.stringify({ data: { data: { data: { data: { foo: 1 } } } } })),
    ).toThrow(/no inventory shape/);
    expect(() => parseInventoryJson(JSON.stringify({ InventoryJson: "{oops" }))).toThrow(
      /no inventory shape/,
    );
    expect(() => parseInventoryJson(JSON.stringify({ InventoryJson: "42" }))).toThrow(
      /no inventory shape/,
    );
    expect(() => parseInventoryJson(JSON.stringify({ data: null }))).toThrow(/no inventory shape/);
  });
});

describe("normalizeInventory — grouped golden fixture", () => {
  const inv = normalizeInventory(parseInventoryJson(groupedText), {
    fetchedAt: "2026-12-05T00:00:00Z",
    accountId: "acct-2",
    rawPath: "memory-scan",
  });

  it("maps counts and XP-derived mastery (Ash line)", () => {
    expect(inv.accountId).toBe("acct-2");
    expect(inv.fetchedAt).toBe("2026-12-05T00:00:00Z");
    expect(inv.rawPath).toBe("memory-scan");

    expect(inv.entries.get("/Lotus/Powersuits/Ninja/Ninja")).toEqual({
      count: 1,
      level: 30, // 192000 XP caps at MASTERY_LEVEL
      mastered: true,
    });
    expect(inv.entries.get("/Lotus/Powersuits/Ninja/AshPrime")).toEqual({
      count: 1,
      level: 12, // 72000 / 6000
      mastered: false,
    });
    expect(inv.entries.get("/Lotus/Types/Items/MiscItems/OrokinCell")!.count).toBe(42);
  });

  it("duplicate rows across categories sum counts and take the max level", () => {
    expect(inv.entries.get("/Lotus/Weapons/Tenno/Pistol/AutoPistol")).toEqual({
      count: 3, // 1 + 2
      level: 30, // max(186000 XP -> 31 capped, 42000 XP -> 7)
      mastered: true,
    });
  });

  it("sub-rank XP floors up to level 1; zero XP stays an owned slot", () => {
    expect(inv.entries.get("/Lotus/Weapons/Tenno/Melee/Galettes/Galettes")).toEqual({
      count: 1,
      level: 1, // 5999 XP: ranked once, below one full rank
      mastered: false,
    });
    expect(inv.entries.get("/Lotus/Weapons/Tenno/Rifle/TennoGrail")).toEqual({
      count: 1,
      level: 0,
      mastered: false,
    });
  });

  it("misc rows keep the ItemCount-0 -> 1 rule; blueprints and mods carry no mastery", () => {
    expect(inv.entries.get("/Lotus/Types/Items/MiscItems/PolicyNote")!.count).toBe(1);
    expect(
      inv.entries.get("/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisComponent"),
    ).toEqual({ count: 1, level: 0, mastered: false });
    expect(inv.entries.get("/Lotus/Upgrades/Mods/Common/Melee/HeavyCaliber")).toEqual({
      count: 5,
      level: 0,
      mastered: false,
    });
    expect(inv.entries.size).toBe(9);
    expect([...inv.entries.keys()]).not.toContain("");
  });
});

describe("normalizeInventory — legacy golden fixture", () => {
  const inv = normalizeInventory(parseInventoryJson(sampleText), {
    fetchedAt: "2026-12-03T00:00:00Z",
    accountId: "acct-1",
    rawPath: "C:/imports/inventory.json",
  });

  it("maps counts, levels and mastery (Ash line)", () => {
    expect(inv.accountId).toBe("acct-1");
    expect(inv.fetchedAt).toBe("2026-12-03T00:00:00Z");
    expect(inv.rawPath).toBe("C:/imports/inventory.json");

    expect(inv.entries.get("/Lotus/Powersuits/Ninja/Ninja")).toEqual({
      count: 1,
      level: 30,
      mastered: true,
    });
    expect(inv.entries.get("/Lotus/Powersuits/Ninja/AshPrime")).toEqual({
      count: 1,
      level: 12,
      mastered: false,
    });
    expect(inv.entries.get("/Lotus/Types/Items/MiscItems/OrokinCell")!.count).toBe(42);
  });

  it("duplicate inventory rows sum, duplicate level rows take the max", () => {
    expect(inv.entries.get("/Lotus/Weapons/Tenno/Pistol/AutoPistol")).toEqual({
      count: 3, // 1 + 2
      level: 30, // max(30, 7)
      mastered: true,
    });
  });

  it("level-0 slots are owned but not mastered; bad rows are skipped", () => {
    expect(inv.entries.get("/Lotus/Weapons/Tenno/Melee/Galettes/Galettes")).toEqual({
      count: 1,
      level: 0,
      mastered: false,
    });
    expect(inv.entries.get("/Lotus/Types/Items/MiscItems/PolicyNote")!.count).toBe(1); // ItemCount 0 -> 1
    expect([...inv.entries.keys()]).not.toContain("");
    expect(inv.entries.size).toBe(8); // +Galettes (level-only row = owned)
  });

  it("owned part shows as its own entry", () => {
    expect(
      inv.entries.get("/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisComponent"),
    ).toEqual({ count: 1, level: 0, mastered: false });
  });
});

describe("normalizeInventory — defensive inputs", () => {
  it("tolerates null rows, wrong types, and missing arrays", () => {
    const inv = normalizeInventory(
      {
        Inventory: [null, { ItemTypeId: "" }, { ItemTypeId: 42 }, { ItemTypeId: "/a" }] as never,
        ItemLevels: [null, { ItemTypeSA: "/b", Level: "x" } as never, { ItemTypeSA: "" }],
      },
      { fetchedAt: "2026-12-03T00:00:00Z" },
    );
    const inv2 = normalizeInventory({ Inventory: [{ ItemTypeId: "/c" }] }, { fetchedAt: "x" });
    expect(inv2.entries.size).toBe(1); // ItemLevels missing entirely
    expect(inv.accountId).toBe("");
    expect(inv.rawPath).toBe("");
    expect(inv.entries.get("/a")).toEqual({ count: 1, level: 0, mastered: false });
    expect(inv.entries.get("/b")).toEqual({ count: 1, level: 0, mastered: false });
    expect(inv.entries.size).toBe(2);
  });

  it("negative or fractional levels clamp/round", () => {
    const inv = normalizeInventory(
      {
        ItemLevels: [
          { ItemTypeSA: "/x", Level: -5 },
          { ItemTypeSA: "/y", Level: 29.7 },
        ],
      },
      { fetchedAt: "2026-12-03T00:00:00Z" },
    );
    expect(inv.entries.get("/x")!.level).toBe(0);
    expect(inv.entries.get("/y")!.level).toBe(29);
    expect(inv.entries.get("/y")!.mastered).toBe(false);
  });

  it("MASTERY_LEVEL boundary", () => {
    const inv = normalizeInventory(
      { ItemLevels: [{ ItemTypeSA: "/x", Level: MASTERY_LEVEL }] },
      { fetchedAt: "2026-12-03T00:00:00Z" },
    );
    expect(inv.entries.get("/x")!.mastered).toBe(true);
  });

  it("legacy rows keyed by ItemType (hybrid payload) still resolve", () => {
    const inv = normalizeInventory(
      {
        Inventory: [{ ItemType: "/h" }],
        ItemLevels: [{ ItemType: "/l", Level: 5 }],
      },
      { fetchedAt: "x" },
    );
    expect(inv.entries.get("/h")).toEqual({ count: 1, level: 0, mastered: false });
    expect(inv.entries.get("/l")).toEqual({ count: 1, level: 5, mastered: false });
  });

  it("grouped rows skip junk and unreadable XP", () => {
    const inv = normalizeInventory(
      {
        LongGuns: [
          null,
          42,
          "x",
          {},
          { ItemType: "" },
          { ItemType: 7 },
          { ItemType: "/g" },
        ] as never,
      },
      { fetchedAt: "x" },
    );
    expect(inv.entries.size).toBe(1);
    expect(inv.entries.get("/g")).toEqual({ count: 1, level: 0, mastered: false });

    const xp = normalizeInventory(
      {
        LongGuns: [
          { ItemType: "/a", XP: 0 },
          { ItemType: "/b", XP: -5 },
          { ItemType: "/c", XP: "x" },
          { ItemType: "/d", XP: Number.NaN },
        ],
      },
      { fetchedAt: "x" },
    );
    expect(xp.entries.size).toBe(4);
    for (const key of ["/a", "/b", "/c", "/d"]) {
      expect(xp.entries.get(key)!.level).toBe(0);
    }
  });

  it("XP maps to level with sub-rank floor and mastery cap", () => {
    const rows = [5999, 6000, 12500, 179999, 180000, 10_000_000].map((xp, i) => ({
      ItemType: `/xp/${i}`,
      XP: xp,
    }));
    const inv = normalizeInventory({ LongGuns: rows }, { fetchedAt: "x" });
    expect(inv.entries.get("/xp/0")!.level).toBe(1); // 5999: ranked once
    expect(inv.entries.get("/xp/1")!.level).toBe(1); // 6000 = one rank
    expect(inv.entries.get("/xp/2")!.level).toBe(2); // 12500 floors
    expect(inv.entries.get("/xp/3")!.level).toBe(29); // 179999: just short
    expect(inv.entries.get("/xp/3")!.mastered).toBe(false);
    expect(inv.entries.get("/xp/4")!.level).toBe(MASTERY_LEVEL); // 180000 = 30 ranks
    expect(inv.entries.get("/xp/4")!.mastered).toBe(true);
    expect(inv.entries.get("/xp/5")!.level).toBe(MASTERY_LEVEL); // capped
    expect(MASTERY_XP_PER_RANK * MASTERY_LEVEL).toBe(180000); // pins the boundary
  });
});

describe("serialize/deserialize round trip", () => {
  it("survives JSON stringify (IPC/persistence shape)", () => {
    const inv = normalizeInventory(parseInventoryJson(sampleText), {
      fetchedAt: "2026-12-03T00:00:00Z",
      accountId: "acct-1",
      rawPath: "x.json",
    });
    const back = deserializeInventory(JSON.parse(JSON.stringify(serializeInventory(inv))));
    expect(back.entries).toBeInstanceOf(Map);
    expect(back.entries.get("/Lotus/Powersuits/Ninja/Ninja")!.mastered).toBe(true);
    expect(back).toMatchObject({ accountId: "acct-1", fetchedAt: "2026-12-03T00:00:00Z" });
  });
});

liveSuite("parseInventoryJson — captured live response", () => {
  // Frozen golden capture (2026-12-05): 1285 entries, 110 mastered. Recapture
  // with npm run inventory:capture may move those counts — update expectations
  // deliberately, not silently.
  const normalizeLive = () =>
    normalizeInventory(parseInventoryJson(readFileSync(livePath, "utf8")), {
      fetchedAt: "2026-12-05T00:00:00Z",
      accountId: "captured",
    });

  it("parses DE's real payload end to end with sane entries", () => {
    const inv = normalizeLive();
    expect(inv.entries.size).toBe(1285);
    let mastered = 0;
    for (const [key, entry] of inv.entries) {
      expect(key, "every entry has a non-empty uniqueName").not.toBe("");
      expect(entry.count).toBeGreaterThanOrEqual(1);
      expect(entry.level).toBeGreaterThanOrEqual(0);
      expect(entry.level).toBeLessThanOrEqual(MASTERY_LEVEL);
      expect(entry.mastered).toBe(entry.level >= MASTERY_LEVEL);
      if (entry.mastered) mastered++;
    }
    expect(mastered).toBe(110);
  });

  it("XP-derived mastery matches the account's real progression", () => {
    const inv = normalizeLive();
    // 40,956,514 XP — far past rank 30.
    expect(inv.entries.get("/Lotus/Powersuits/Pagemaster/Pagemaster")).toEqual({
      count: 1,
      level: MASTERY_LEVEL,
      mastered: true,
    });
    // 940,766 XP — past the 180k mastered boundary, capped at 30.
    expect(inv.entries.get("/Lotus/Powersuits/Excalibur/Excalibur")).toEqual({
      count: 1,
      level: MASTERY_LEVEL,
      mastered: true,
    });
    // 74,582 XP — the capture's only sub-boundary row: floor(74582/6000) = 12.
    expect(
      inv.entries.get(
        "/Lotus/Weapons/Sentients/OperatorAmplifiers/SentTrainingAmplifier/OperatorTrainingAmpWeapon",
      ),
    ).toEqual({ count: 1, level: 12, mastered: false });
  });

  it("gear without an XP field stays an owned level-0 slot", () => {
    const inv = normalizeLive();
    expect(
      inv.entries.get("/Lotus/Powersuits/Archwing/DemolitionJetPack/DemolitionJetPack"),
    ).toEqual({ count: 1, level: 0, mastered: false });
    expect(inv.entries.get("/Lotus/Powersuits/EntratiMech/ThanoTech")).toEqual({
      count: 1,
      level: 0,
      mastered: false,
    });
    // six trait prints share one ItemType: counts merge, none carry XP.
    expect(inv.entries.get("/Lotus/Types/Game/KubrowPet/ImprintedTraitPrint")).toEqual({
      count: 6,
      level: 0,
      mastered: false,
    });
  });
});
