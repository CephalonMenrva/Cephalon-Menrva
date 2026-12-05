import { beforeEach, describe, expect, it, vi } from "vitest";

const handlers = new Map<string, () => unknown>();

vi.mock("electron", () => ({
  app: { getPath: () => "/tmp/wfc-test", getAppPath: () => "/tmp/wfc-test" },
  ipcMain: {
    handle: (channel: string, handler: () => unknown) => {
      handlers.set(channel, handler);
    },
  },
}));

import { IPC } from "../../shared/ipcChannels";
import type { ItemDb, ItemDbEntry } from "../../main/data/itemDb/types";
import { registerCraftingUsageIpc } from "../../main/crafting/service";

const weapon = (uniqueName: string, name: string): ItemDbEntry => ({
  uniqueName,
  name,
  category: "primary",
  type: "Rifle",
  isPrime: false,
  variantType: null,
  baseUniqueName: null,
  parts: [],
  craftRequires: [],
  tradable: false,
  buildPrice: null,
  icon: null,
});

const DB: ItemDb = {
  schema: 1,
  builtAt: "2026-12-01T00:00:00Z",
  sources: {},
  entries: [weapon("/w/bolto", "Bolto"), weapon("/w/akbolto", "Akbolto")],
};
const BUNDLED = JSON.stringify({
  schema: 1,
  builtAt: "2026-12-01T00:00:00Z",
  source: "test",
  edges: [
    {
      ingredient: "/w/bolto",
      ingredientName: "Bolto",
      count: 2,
      consumer: "/w/akbolto",
      consumerName: "Akbolto",
    },
  ],
});

const call = async () => (await handlers.get(IPC.CRAFTING_GET_USAGE)!)() as Record<string, unknown>;

describe("crafting usage IPC (M6.8)", () => {
  beforeEach(() => handlers.clear());

  it("serves the wiki-derived payload and memoizes it per app run", async () => {
    let fetches = 0;
    const service = registerCraftingUsageIpc({
      getItemDb: async () => DB,
      fetchWikiText: async () => {
        fetches++;
        return "* {{Weapon|Bolto}} + {{Weapon|Bolto}} → {{Weapon|Akbolto}}";
      },
      readBundledText: async () => BUNDLED,
      now: () => new Date("2026-12-04T00:00:00Z"),
    });
    const usage = (await call()) as { source: string; edges: Array<{ count: number }> };
    expect(usage.source).toBe("wiki");
    expect(usage.edges[0].count).toBe(2);
    // second renderer query: same memoized payload, no second fetch
    await service.getUsage();
    expect(fetches).toBe(1);
  });

  it("serves the bundled fallback when the wiki is unreachable", async () => {
    registerCraftingUsageIpc({
      getItemDb: async () => DB,
      fetchWikiText: async () => Promise.reject(new Error("offline")),
      readBundledText: async () => BUNDLED,
      now: () => new Date("2026-12-04T00:00:00Z"),
    });
    const usage = (await call()) as { source: string; edges: unknown[] };
    expect(usage.source).toBe("bundled");
    expect(usage.edges).toHaveLength(1);
  });

  it("a failed computation is retried on the next query", async () => {
    let attempts = 0;
    registerCraftingUsageIpc({
      getItemDb: async () => {
        attempts++;
        if (attempts === 1) throw new Error("db cold");
        return DB;
      },
      fetchWikiText: async () => Promise.reject(new Error("offline")),
      readBundledText: async () => BUNDLED,
      now: () => new Date("2026-12-04T00:00:00Z"),
    });
    await expect(call()).rejects.toThrow("db cold");
    expect((await call()) as { source: string }).toMatchObject({ source: "bundled" });
    expect(attempts).toBe(2);
  });
});
