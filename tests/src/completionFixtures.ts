// Shared fixture data + fake bridge for the M4 checklist view tests.

import type {
  AppSettings,
  ChecklistEntry,
  CompletionSummary,
  CraftingUsage,
  DropRow,
  IconPrefetchProgress,
  UpdateStatus,
  WfcApi,
} from "../../shared/api";
import { DEFAULT_SETTINGS } from "../../shared/api";

function part(uniqueName: string, name: string, owned: boolean) {
  return { uniqueName, name, owned };
}

export const ENTRIES: ChecklistEntry[] = [
  {
    uniqueName: "/wf/ash",
    name: "Ash",
    category: "warframe",
    type: "Warframe",
    stage: "mastered",
    level: 30,
    buildPrice: 15000,
    pinned: false,
    parts: [
      part("/p/ash-c", "Ash Chassis", true),
      part("/p/ash-n", "Ash Neuroptics", true),
      part("/p/ash-s", "Ash Systems", true),
    ],
    icon: "Ash.png",
  },
  {
    uniqueName: "/wf/ashprime",
    name: "Ash Prime",
    category: "warframe",
    type: "Warframe",
    stage: "partial",
    level: 0,
    buildPrice: 25000,
    pinned: true,
    parts: [
      part("/p/ap-c", "Ash Prime Chassis", true),
      part("/p/ap-n", "Ash Prime Neuroptics", false),
      part("/p/ap-s", "Ash Prime Systems", false),
    ],
  },
  {
    uniqueName: "/wf/mag",
    name: "Mag",
    category: "warframe",
    type: "Warframe",
    stage: "missing",
    level: 0,
    buildPrice: 15000,
    pinned: false,
    parts: [
      part("/p/mag-c", "Mag Chassis", false),
      part("/p/mag-n", "Mag Neuroptics", false),
      part("/p/mag-s", "Mag Systems", false),
    ],
  },
  {
    uniqueName: "/w/skana",
    name: "Skana",
    category: "primary",
    type: "Rifle",
    stage: "built",
    level: 7,
    buildPrice: 15000,
    pinned: false,
    parts: [],
  },
  {
    uniqueName: "/w/latron",
    name: "Latron Wraith",
    category: "primary",
    type: "Rifle",
    stage: "missing",
    level: 0,
    buildPrice: 50000,
    pinned: false,
    parts: [],
  },
];

export const DROPS: Record<string, DropRow[]> = {
  "Ash Prime Neuroptics": [
    {
      itemName: "Ash Prime Neuroptics",
      key: "ash prime neuroptics",
      rarity: "Uncommon",
      chance: 25.66,
      rotation: null,
      place: "Lith A3 Relic",
      gameMode: null,
      enemyName: null,
      relicTier: "Lith",
      relicName: "A3",
      source: "relic",
    },
  ],
  "Ash Prime Systems": [
    {
      itemName: "Ash Prime Systems",
      key: "ash prime systems",
      rarity: "Rare",
      chance: 12.5,
      rotation: "C",
      place: "Eurasia / Exterminate",
      gameMode: "Exterminate",
      enemyName: null,
      relicTier: null,
      relicName: null,
      source: "mission",
    },
    {
      itemName: "Ash Prime Systems",
      key: "ash prime systems",
      rarity: "Rare",
      chance: null,
      rotation: null,
      place: "Axi A2 Relic",
      gameMode: null,
      enemyName: null,
      relicTier: "Axi",
      relicName: null,
      source: "relic",
    },
    {
      itemName: "Ash Prime Systems",
      key: "ash prime systems",
      rarity: null,
      chance: null,
      rotation: null,
      place: "Baro Ki'Teer",
      gameMode: null,
      enemyName: null,
      relicTier: null,
      relicName: null,
      source: "transient",
    },
  ],
  "Mag Chassis": [
    {
      itemName: "Mag Chassis",
      key: "mag chassis",
      rarity: null,
      chance: null,
      rotation: null,
      place: "Orbiter Vendor",
      gameMode: null,
      enemyName: null,
      relicTier: null,
      relicName: null,
      source: "enemyBlueprint",
    },
  ],
};

/** Summary fixture; `hasInventory: false` reproduces the fresh-install state. */
export function makeSummary(entries: ChecklistEntry[], hasInventory = true): CompletionSummary {
  const counts = { missing: 0, partial: 0, built: 0, mastered: 0 };
  for (const e of entries) counts[e.stage]++;
  const total = entries.length;
  return {
    hasInventory,
    inventoryFetchedAt: "2026-12-02T00:00:00Z",
    total,
    percent: total === 0 ? 0 : Math.round((counts.mastered / total) * 1000) / 10,
    counts,
    byCategory: [
      {
        category: "warframe",
        total: 3,
        percent: 33.3,
        counts: { missing: 1, partial: 1, built: 0, mastered: 1 },
      },
      {
        category: "primary",
        total: 2,
        percent: 0,
        counts: { missing: 1, partial: 0, built: 1, mastered: 0 },
      },
    ],
    easiest: entries.filter((e) => e.stage !== "mastered").slice(0, 10),
  };
}

export interface FakeBridge {
  api: Partial<WfcApi>;
  calls: string[];
  settings: AppSettings;
  iconProgress: IconPrefetchProgress | null;
  update: UpdateStatus;
  /** M6.8 payload served by getCraftingUsage; null = not loaded. */
  usage: CraftingUsage | null;
  setEntries(next: ChecklistEntry[]): void;
  pushStatus(): void;
  pushIconProgress(p: IconPrefetchProgress | null): void;
  pushUpdate(s: UpdateStatus): void;
  summary: CompletionSummary;
}

export function installBridge(entries: ChecklistEntry[] = ENTRIES): FakeBridge {
  let current = entries.map((e) => ({ ...e, parts: e.parts.map((p) => ({ ...p })) }));
  const calls: string[] = [];
  const listeners: ((s: never) => void)[] = [];
  const iconListeners: ((p: IconPrefetchProgress) => void)[] = [];
  const updateListeners: ((s: UpdateStatus) => void)[] = [];
  const bridge: FakeBridge = {
    api: {} as Partial<WfcApi>,
    calls,
    settings: { ...DEFAULT_SETTINGS },
    iconProgress: null,
    update: { kind: "idle" },
    usage: null,
    setEntries(next) {
      current = next;
    },
    pushStatus() {
      for (const l of listeners) l(undefined as never);
    },
    pushIconProgress(p) {
      bridge.iconProgress = p;
      for (const l of iconListeners) l(p as IconPrefetchProgress);
    },
    pushUpdate(s) {
      bridge.update = s;
      for (const l of updateListeners) l(s);
    },
    summary: makeSummary(current),
  };
  const api: Partial<WfcApi> = {
    getCompletionSummary: async () => makeSummary(current),
    getCompletionChecklist: async () => current,
    getDropSources: async (name) => DROPS[name] ?? [],
    setCompletionPin: async (uniqueName) => {
      calls.push(`pin:${uniqueName}`);
      // Replace immutably — main rebuilds the checklist from the override
      // lists on every fetch, and an in-place mutation would keep the old
      // array identity (memoized `entries` consumers never recompute).
      current = current.map((e) => (e.uniqueName === uniqueName ? { ...e, pinned: !e.pinned } : e));
      return { pinned: current.filter((e) => e.pinned).map((e) => e.uniqueName), excluded: [] };
    },
    setCompletionExclude: async (uniqueName) => {
      calls.push(`exclude:${uniqueName}`);
      current = current.filter((e) => e.uniqueName !== uniqueName);
      return { pinned: [], excluded: [uniqueName] };
    },
    getSettings: async () => bridge.settings,
    getCraftingUsage: async () => bridge.usage,
    setSettings: async (patch) => {
      bridge.settings = { ...bridge.settings, ...patch };
      return bridge.settings;
    },
    prefetchIcons: async () => {
      calls.push("icons-prefetch");
      return { ok: true, total: 3, cached: 0, fetched: 3, failed: 0 };
    },
    clearIconCache: async () => {
      calls.push("icons-clear");
    },
    onIconPrefetchProgress: (cb) => {
      iconListeners.push(cb);
      return () => iconListeners.splice(iconListeners.indexOf(cb), 1);
    },
    checkForUpdates: async () => {
      calls.push("update-check");
      return bridge.update;
    },
    downloadUpdate: async () => {
      calls.push("update-download");
      return bridge.update;
    },
    installUpdate: () => {
      calls.push("update-install");
    },
    getUpdateStatus: async () => bridge.update,
    onUpdateStatus: (cb) => {
      updateListeners.push(cb);
      return () => updateListeners.splice(updateListeners.indexOf(cb), 1);
    },
    onInventoryStatus: (cb) => {
      listeners.push(cb as (s: never) => void);
      return () => listeners.splice(listeners.indexOf(cb as (s: never) => void), 1);
    },
  };
  bridge.api = api;
  Object.defineProperty(window, "api", { value: api, configurable: true });
  return bridge;
}

export function clearBridge(): void {
  Object.defineProperty(window, "api", { value: undefined, configurable: true });
}
