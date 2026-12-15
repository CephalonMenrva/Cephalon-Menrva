import { beforeEach, describe, expect, it, vi } from "vitest";

const handlers = new Map<string, (args?: unknown) => unknown>();
const state = {
  data: null as string | null,
  tmp: undefined as string | undefined,
};

vi.mock("electron", () => ({
  app: { getPath: () => "/tmp/wfc-test" },
  ipcMain: {
    handle: (channel: string, handler: (args?: unknown) => unknown) => {
      handlers.set(channel, handler);
    },
  },
}));

import { IPC } from "../../shared/ipcChannels";
import type { ItemDb, ItemDbEntry } from "../../main/data/itemDb/types";
import { normalizeInventory } from "../../main/inventory/normalize";
import type { NormalizedInventory } from "../../main/inventory/types";
import { registerCompletionIpc } from "../../main/completion/service";

const call = async (channel: string, arg?: unknown) =>
  (await handlers.get(channel)!.call(undefined, undefined, arg)) as Record<string, unknown>;

function entry(partial: Partial<ItemDbEntry> & { uniqueName: string; name: string }): ItemDbEntry {
  return {
    category: "warframe",
    type: "Warframe",
    isPrime: false,
    variantType: null,
    baseUniqueName: null,
    parts: [],
    craftRequires: [],
    tradable: false,
    buildPrice: null,
    icon: null,
    ...partial,
  };
}

const DB: ItemDb = {
  schema: 1,
  builtAt: "2026-12-01T00:00:00Z",
  sources: {},
  entries: [
    entry({
      uniqueName: "/wf/ash",
      name: "Ash",
      parts: [{ uniqueName: "/part/ash chassis", name: "Ash Chassis", icon: null }],
    }),
    entry({ uniqueName: "/w/skana", name: "Skana", category: "primary", type: "Rifle" }),
  ],
};

const INV: NormalizedInventory = normalizeInventory(
  { ItemLevels: [{ ItemTypeSA: "/wf/ash", Level: 30 }], Inventory: [] },
  { fetchedAt: "2026-12-02T00:00:00Z" },
);

const fs = {
  write: async (_p: string, data: string) => {
    state.tmp = data;
  },
  rename: async () => {
    state.data = state.tmp ?? null;
  },
  read: async (p: string) => {
    if (!p.includes("wfc-test") || state.data === null) throw new Error("ENOENT");
    return state.data;
  },
};

function register(inventory: NormalizedInventory | null = INV): void {
  registerCompletionIpc({
    getItemDb: async () => DB,
    getInventory: () => inventory,
    persistence: { fs, now: () => new Date() },
  });
}

describe("completion IPC (M4.1)", () => {
  beforeEach(() => {
    handlers.clear();
    state.data = null;
    state.tmp = undefined;
    register();
  });

  it("summary joins DB x inventory", async () => {
    const s = await call(IPC.COMPLETION_GET_SUMMARY);
    expect(s).toMatchObject({
      hasInventory: true,
      total: 2,
      percent: 50,
      counts: { missing: 1, partial: 0, built: 0, mastered: 1 },
    });
  });

  it("summary without inventory -> everything missing", () => {
    register(null);
    return expect(call(IPC.COMPLETION_GET_SUMMARY)).resolves.toMatchObject({
      hasInventory: false,
      counts: { missing: 2, partial: 0, built: 0, mastered: 0 },
    });
  });

  it("checklist carries part ownership", async () => {
    const rows = (await call(IPC.COMPLETION_GET_CHECKLIST)) as Array<{
      uniqueName: string;
      parts: Array<{ owned: boolean }>;
    }>;
    expect(rows.map((r) => r.uniqueName)).toEqual(["/wf/ash", "/w/skana"]);
    expect(rows[0].parts[0].owned).toBe(false);
  });

  it("pins persist to userData and survive a re-registration (reload)", async () => {
    expect((await call(IPC.COMPLETION_SET_PIN, "/wf/ash")).pinned as string[]).toEqual(["/wf/ash"]);
    handlers.clear();
    register(); // fresh service, same virtual disk
    const rows = (await call(IPC.COMPLETION_GET_CHECKLIST)) as Array<{
      uniqueName: string;
      pinned: boolean;
    }>;
    expect(rows.find((r) => r.uniqueName === "/wf/ash")!.pinned).toBe(true);
    expect((await call(IPC.COMPLETION_SET_PIN, "/wf/ash")).pinned as string[]).toEqual([]);
  });

  it("exclusions remove rows from summary + checklist", async () => {
    await call(IPC.COMPLETION_SET_EXCLUDE, "/w/skana");
    expect((await call(IPC.COMPLETION_GET_SUMMARY)).total).toBe(1);
    const rows = (await call(IPC.COMPLETION_GET_CHECKLIST)) as Array<{ uniqueName: string }>;
    expect(rows.map((r) => r.uniqueName)).toEqual(["/wf/ash"]);
  });

  it("the excluded channel serves exactly those rows, newest first; toggling back removes them", async () => {
    await call(IPC.COMPLETION_SET_EXCLUDE, "/wf/ash");
    await call(IPC.COMPLETION_SET_EXCLUDE, "/w/skana");
    const hidden = (await call(IPC.COMPLETION_GET_EXCLUDED)) as Array<{ uniqueName: string }>;
    expect(hidden.map((r) => r.uniqueName)).toEqual(["/w/skana", "/wf/ash"]);
    await call(IPC.COMPLETION_SET_EXCLUDE, "/wf/ash"); // restore
    const after = (await call(IPC.COMPLETION_GET_EXCLUDED)) as Array<{ uniqueName: string }>;
    expect(after.map((r) => r.uniqueName)).toEqual(["/w/skana"]);
  });

  it("junk overrides on disk are sanitized, not fatal", async () => {
    state.data = '{"pinned": [7, "/wf/ash", "/wf/ash"], "excluded": "nope"}';
    register();
    expect((await call(IPC.COMPLETION_SET_PIN, "/w/skana")).pinned as string[]).toEqual([
      "/wf/ash",
      "/w/skana",
    ]);
  });

  it("corrupt overrides JSON is quarantined and treated as empty", async () => {
    state.data = "{broken";
    register();
    const rows = (await call(IPC.COMPLETION_GET_CHECKLIST)) as Array<{ pinned: boolean }>;
    expect(rows.every((r) => !r.pinned)).toBe(true);
  });

  it("item DB failure rejects the IPC cleanly", async () => {
    registerCompletionIpc({
      getItemDb: async () => {
        throw new Error("item-db.json not found");
      },
      getInventory: () => INV,
      persistence: { fs, now: () => new Date() },
    });
    await expect(call(IPC.COMPLETION_GET_SUMMARY)).rejects.toThrow("not found");
  });
});
