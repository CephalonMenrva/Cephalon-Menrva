import { beforeEach, describe, expect, it, vi } from "vitest";

const handlers = new Map<string, (args?: unknown) => unknown>();

vi.mock("electron", () => ({
  app: { getPath: () => "/tmp/wfc-test" },
  ipcMain: {
    handle: (channel: string, handler: (args?: unknown) => unknown) => {
      handlers.set(channel, handler);
    },
  },
}));

import { IPC } from "../../shared/ipcChannels";
import type { ChecklistEntry } from "../../main/completion/types";
import type { RelicTable } from "../../main/data/relicData";
import { normalizeInventory } from "../../main/inventory/normalize";
import { registerRelicIpc } from "../../main/relics/service";

const call = async (channel: string) =>
  (await handlers.get(channel)!.call(undefined, undefined)) as Record<string, unknown>;

const TABLES: RelicTable[] = [
  {
    id: "Axi A1",
    tier: "Axi",
    table: "A1",
    variants: [{ state: "Intact", uniqueName: "/n/AxiA1s", icon: "/art/I.png" }],
    rewards: [
      {
        itemName: "Ash Prime Neuroptics",
        key: "ash prime neuroptics",
        rarity: "Rare",
        chance: 12,
        chances: {},
      },
    ],
  },
];

const checklist: ChecklistEntry[] = [
  {
    uniqueName: "/wf/ashp",
    name: "Ash Prime",
    category: "warframe",
    type: "Warframe",
    isPrime: true,
    stage: "partial",
    level: 0,
    buildPrice: null,
    pinned: false,
    parts: [{ uniqueName: "/p/neuro", name: "Ash Prime Neuroptics", owned: false, icon: null }],
    craftRequires: [],
  },
];

const INV = normalizeInventory(
  { Inventory: [{ ItemTypeId: "/n/AxiA1s", ItemCount: 2 }], ItemLevels: [] },
  { fetchedAt: "2026-12-03T00:00:00Z" },
);

describe("relic service IPC (M6.1b)", () => {
  beforeEach(() => handlers.clear());

  it("RELICS_GET_VIEW joins tables, inventory and checklist", async () => {
    registerRelicIpc({
      getRelicTables: async () => TABLES,
      getInventory: () => INV,
      getChecklist: async () => checklist,
    });
    const view = await call(IPC.RELICS_GET_VIEW);
    expect(view.hasInventory).toBe(true);
    expect(view.totalTables).toBe(1);
    expect(view.ownedTables).toBe(1);
    expect(view.neededTables).toBe(1);
    const entries = view.entries as Array<Record<string, unknown>>;
    expect(entries[0].own).toEqual({ states: { Intact: 2 }, total: 2, anyOwned: true });
    expect((entries[0].helps as unknown[]).length).toBe(1);
  });

  it("null inventory -> view without ownership", async () => {
    registerRelicIpc({
      getRelicTables: async () => TABLES,
      getInventory: () => null,
      getChecklist: async () => checklist,
    });
    const view = await call(IPC.RELICS_GET_VIEW);
    expect(view.hasInventory).toBe(false);
    expect(view.ownedTables).toBe(0);
  });
});
