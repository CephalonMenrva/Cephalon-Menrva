import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { decryptLastData, importInventoryFile } from "../../main/inventory/importService";
import { InventoryParseError } from "../../main/inventory/normalize";

const fixture = (p: string) =>
  readFileSync(path.join(process.cwd(), "tests", "fixtures", "inventory", p));

const files: Record<string, Uint8Array> = {
  "C:/in/inventory.json": fixture("inventory-sample.json"),
  "C:/in/lastData.dat": fixture("lastData-sample.dat"),
  "C:/in/UPPER.DAT": fixture("lastData-sample.dat"),
  "C:/in/broken.dat": Buffer.from("not encrypted data at all, definitely not 16-byte aligned"),
  "C:/in/broken.json": Buffer.from("{oops"),
  "C:/in/snapshot.json": fixture("snapshot-sample.json"),
  "C:/in/snapshot-broken.json": fixture("snapshot-broken.json"),
};
const readFile = async (p: string) => {
  const f = files[p];
  if (!f) throw new Error("ENOENT");
  return f;
};
const opts = { fetchedAt: "2026-12-03T00:00:00Z", readFile };

describe("decryptLastData", () => {
  it("round-trips AlecaFrame lastData.dat to the same JSON", () => {
    const text = decryptLastData(files["C:/in/lastData.dat"]);
    expect(JSON.parse(text).Inventory).toHaveLength(9);
  });

  it("throws InventoryParseError on undecryptable input", () => {
    expect(() => decryptLastData(files["C:/in/broken.dat"])).toThrow(InventoryParseError);
  });
});

describe("importInventoryFile", () => {
  it("imports inventory.json (senpai format)", async () => {
    const inv = await importInventoryFile("C:/in/inventory.json", opts);
    expect(inv.rawPath).toBe("C:/in/inventory.json");
    expect(inv.fetchedAt).toBe("2026-12-03T00:00:00Z");
    expect(inv.entries.get("/Lotus/Powersuits/Ninja/Ninja")!.mastered).toBe(true);
  });

  it("imports lastData.dat (case-insensitive extension)", async () => {
    const viaDat = await importInventoryFile("C:/in/lastData.dat", opts);
    const viaUpper = await importInventoryFile("C:/in/UPPER.DAT", opts);
    expect(viaUpper.entries.size).toBe(viaDat.entries.size);
    expect(viaDat.entries.get("/Lotus/Types/Items/MiscItems/OrokinCell")!.count).toBe(42);
  });

  it("imports this app's exported snapshot, keeping its fetchedAt", async () => {
    const inv = await importInventoryFile("C:/in/snapshot.json", opts);
    expect(inv.rawPath).toBe("C:/in/snapshot.json");
    expect(inv.fetchedAt).toBe("2026-11-30T10:00:00.000Z");
    expect(inv.entries.get("/Lotus/Types/Items/MiscItems/OrokinCell")!.count).toBe(42);
  });

  it("snapshot-shaped but corrupt JSON -> InventoryParseError via the raw parser", async () => {
    await expect(importInventoryFile("C:/in/snapshot-broken.json", opts)).rejects.toThrow(
      InventoryParseError,
    );
  });

  it("wraps read failures", async () => {
    await expect(importInventoryFile("C:/in/missing.json", opts)).rejects.toThrow(
      /cannot read C:\/in\/missing.json/,
    );
  });

  it("wraps decrypt and JSON parse failures as InventoryParseError", async () => {
    await expect(importInventoryFile("C:/in/broken.dat", opts)).rejects.toThrow(
      InventoryParseError,
    );
    await expect(importInventoryFile("C:/in/broken.json", opts)).rejects.toThrow(
      InventoryParseError,
    );
  });
});
