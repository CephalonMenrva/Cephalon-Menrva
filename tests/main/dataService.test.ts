import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const handlers = new Map<string, (args?: unknown) => unknown>();
const state = {
  files: new Map<string, string>(),
  candidates: ["A://res/item-db.json", "A://alt/item-db.json"],
};

vi.mock("electron", () => ({
  app: { getPath: () => "/tmp/wfc-test", getAppPath: () => "/app" },
  ipcMain: {
    handle: (channel: string, handler: (args?: unknown) => unknown) => {
      handlers.set(channel, handler);
    },
  },
}));

import { IPC } from "../../shared/ipcChannels";
import { normalizeItemKey, type DropRow } from "../../main/data/dropData";
import { registerDataService } from "../../main/data/service";

const call = async (channel: string, arg?: unknown, limit?: number) =>
  (await handlers.get(channel)!.call(undefined, undefined, arg, limit)) as unknown;

const ROW: DropRow = {
  itemName: "Ash Chassis Blueprint",
  key: normalizeItemKey("Ash Chassis Blueprint"),
  rarity: "Rare",
  chance: 12.5,
  rotation: "A",
  place: "Mars / Exterminate",
  gameMode: "Exterminate",
  enemyName: null,
  relicTier: null,
  relicName: null,
  source: "mission",
};

const DB = { schema: 1, builtAt: "2026-12-01T00:00:00Z", sources: {}, entries: [] };

const deps = {
  readFile: async (p: string) => {
    const hit = state.files.get(p);
    if (hit === undefined) throw new Error(`ENOENT ${p}`);
    return hit;
  },
  resourceCandidates: (fileName: string) =>
    state.candidates.map((c) => c.replace("item-db.json", fileName)),
};

describe("data service IPC (M4.1)", () => {
  beforeEach(() => {
    handlers.clear();
    state.files = new Map();
    state.candidates = ["A://res/item-db.json", "A://alt/item-db.json"];
    state.files.set("A://res/item-db.json", JSON.stringify(DB));
    state.files.set("A://res/drop-rows.json", JSON.stringify([ROW]));
    state.files.set(
      "A://res/relics.json",
      JSON.stringify({ schema: 1, builtAt: "x", sources: {}, tables: [] }),
    );
    registerDataService(deps);
  });

  afterEach(() => vi.restoreAllMocks());

  it("serves the item DB from the first candidate location", async () => {
    expect(await call(IPC.DB_GET_ITEM_DATABASE)).toEqual(DB);
  });

  it("memoizes the loaded DB across calls (second call reuses the promise)", async () => {
    const first = await call(IPC.DB_GET_ITEM_DATABASE);
    state.files.delete("A://res/item-db.json"); // even if the file "disappears", memo serves
    expect(await call(IPC.DB_GET_ITEM_DATABASE)).toEqual(first);
  });

  it("falls through candidate locations until a file reads", async () => {
    state.candidates = ["A://missing/item-db.json", "A://res/item-db.json"];
    registerDataService(deps);
    expect(await call(IPC.DB_GET_ITEM_DATABASE)).toEqual(DB);
  });

  it("DB_GET_DROP_SOURCES ranks rows for a display name", async () => {
    const rows = (await call(IPC.DB_GET_DROP_SOURCES, "Ash Chassis Blueprint", 5)) as DropRow[];
    expect(rows).toHaveLength(1);
    expect(rows[0].place).toBe("Mars / Exterminate");
    expect(await call(IPC.DB_GET_DROP_SOURCES, "Nope")).toEqual([]);
  });

  it("DB_GET_DROP_SOURCES defaults the limit to 3", async () => {
    const many: DropRow[] = Array.from({ length: 6 }, (_, i) => ({
      ...ROW,
      rotation: "C",
      chance: i,
    }));
    state.files.set("A://res/drop-rows.json", JSON.stringify(many));
    registerDataService(deps);
    expect(
      (await call(IPC.DB_GET_DROP_SOURCES, "Ash Chassis Blueprint")) as DropRow[],
    ).toHaveLength(3);
  });

  it("a non-numeric limit argument still falls back to 3", async () => {
    const many: DropRow[] = Array.from({ length: 6 }, (_, i) => ({
      ...ROW,
      rotation: "C",
      chance: i,
    }));
    state.files.set("A://res/drop-rows.json", JSON.stringify(many));
    registerDataService(deps);
    const handlers2 = handlers;
    expect(
      (await handlers2
        .get(IPC.DB_GET_DROP_SOURCES)!
        .call(undefined, undefined, "Ash Chassis Blueprint", "9")) as DropRow[],
    ).toHaveLength(3);
  });

  it("DB_STATUS reports readiness once all resources load", async () => {
    expect(await call(IPC.DB_STATUS)).toEqual({
      itemDb: { ready: true, builtAt: "2026-12-01T00:00:00Z", entries: 0 },
      drops: { ready: true, rows: 1 },
      // relics.json records its own build stamp — surfaced verbatim
      // (featuresToAdd.md #7).
      relics: { ready: true, builtAt: "x", tables: 0 },
      error: null,
    });
    // second call reuses the memoized relic promise
    expect(((await call(IPC.DB_STATUS)) as { relics: { tables: number } }).relics.tables).toBe(0);
  });

  it("a missing relics.json leaves relics not-ready but is not an error", async () => {
    state.files.delete("A://res/relics.json");
    registerDataService(deps);
    const status = (await call(IPC.DB_STATUS)) as {
      relics: { ready: boolean; builtAt: string | null; tables: number };
      error: string | null;
    };
    expect(status.relics).toEqual({ ready: false, builtAt: null, tables: 0 });
    expect(status.error).toBeNull();
  });

  it("missing resources -> DB_STATUS error, IPC rejects, retry possible after fix", async () => {
    state.files = new Map();
    registerDataService(deps);
    const status = (await call(IPC.DB_STATUS)) as { itemDb: { ready: boolean }; error: string };
    expect(status.itemDb.ready).toBe(false);
    expect(status.error).toContain("item-db.json not found");
    await expect(call(IPC.DB_GET_ITEM_DATABASE)).rejects.toThrow("not found");
    // Hot-fixing the resource must let a later call succeed (memo was reset).
    state.files.set("A://res/item-db.json", JSON.stringify(DB));
    expect(await call(IPC.DB_GET_ITEM_DATABASE)).toEqual(DB);
  });

  it("broken drop rows do not mask a good item DB in DB_STATUS", async () => {
    state.files.set("A://res/drop-rows.json", "{oops");
    registerDataService(deps);
    const status = (await call(IPC.DB_STATUS)) as {
      itemDb: { ready: boolean };
      drops: { ready: boolean };
      error: string | null;
    };
    expect(status.itemDb.ready).toBe(true);
    expect(status.drops.ready).toBe(false);
    expect(status.error).toBeNull();
  });

  it("non-Error load failure is stringified in DB_STATUS", async () => {
    registerDataService({
      ...deps,
      resourceCandidates: () => {
        throw "boom";
      },
    });
    const status = (await call(IPC.DB_STATUS)) as { error: string };
    expect(status.error).toBe("boom");
  });
});
