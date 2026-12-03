import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  InventoryParseError,
  MASTERY_LEVEL,
  normalizeInventory,
  parseInventoryJson,
} from "../../main/inventory/normalize";
import { deserializeInventory, serializeInventory } from "../../main/inventory/types";

const sampleText = readFileSync(
  path.join(process.cwd(), "tests", "fixtures", "inventory", "inventory-sample.json"),
  "utf8",
);

describe("parseInventoryJson", () => {
  it("accepts a senpai-style inventory.json fixture", () => {
    const raw = parseInventoryJson(sampleText);
    expect(raw.Inventory).toHaveLength(9);
    expect(raw.ItemLevels).toHaveLength(6);
  });

  it("rejects invalid JSON, non-objects and empty shapes", () => {
    expect(() => parseInventoryJson("{oops")).toThrow(InventoryParseError);
    expect(() => parseInventoryJson("[]")).toThrow(/not an object/);
    expect(() => parseInventoryJson("42")).toThrow(/not an object/);
    expect(() => parseInventoryJson('{"foo":1}')).toThrow(/neither Inventory nor ItemLevels/);
  });
});

describe("normalizeInventory — golden fixture", () => {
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
