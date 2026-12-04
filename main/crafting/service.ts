// Crafting-usage IPC (M6.8): one payload per app run (memoized, retried
// after a failure), computed by the pure core in usage.ts. The default deps
// (wiki fetch with timeout, bundled-resource lookup) are the syscall
// boundary; tests inject fakes, e2e points WFC_CRAFTING_WIKI at a dead port
// to exercise the bundled fallback deterministically.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { app, ipcMain } from "electron";
import { IPC } from "../../shared/ipcChannels";
import type { ItemDb } from "../data/itemDb/types";
import type { CraftingUsage } from "./types";
import { computeCraftingUsage, type CraftingUsageDeps } from "./usage";
import { WIKI_RAW_URL } from "./wiki";

/** How long to wait for the wiki before falling back to bundled data. */
export const WIKI_FETCH_TIMEOUT_MS = 10_000;

/* v8 ignore start */ // env + resource-layout boundary (verified by smoke/e2e)
const defaultDeps = (): Omit<CraftingUsageDeps, "getItemDb"> => ({
  fetchWikiText: async () => {
    const url = process.env.WFC_CRAFTING_WIKI ?? WIKI_RAW_URL;
    const res = await fetch(url, { signal: AbortSignal.timeout(WIKI_FETCH_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`wiki fetch failed: HTTP ${res.status}`);
    return res.text();
  },
  readBundledText: async () => {
    const candidates = [
      path.join(process.resourcesPath ?? "", "resources", "crafting-usage.json"), // electron-builder extraResources
      path.join(process.resourcesPath ?? "", "crafting-usage.json"),
      path.join(app.getAppPath(), "resources", "crafting-usage.json"), // dev checkout
    ];
    for (const p of candidates) {
      try {
        return await readFile(p, "utf8");
      } catch {
        // try next candidate location
      }
    }
    throw new Error("crafting-usage.json not found");
  },
  now: () => new Date(),
});
/* v8 ignore stop */

export interface CraftingUsageService {
  getUsage(): Promise<CraftingUsage>;
}

export function registerCraftingUsageIpc(
  deps: Partial<Omit<CraftingUsageDeps, "getItemDb">> & { getItemDb: () => Promise<ItemDb> },
): CraftingUsageService {
  const d: CraftingUsageDeps = { ...defaultDeps(), ...deps };

  let usagePromise: Promise<CraftingUsage> | null = null;
  const getUsage = (): Promise<CraftingUsage> => {
    if (usagePromise === null) {
      usagePromise = computeCraftingUsage(d).catch((e) => {
        usagePromise = null; // a retry after a transient failure must be possible
        throw e;
      });
    }
    return usagePromise;
  };

  ipcMain.handle(IPC.CRAFTING_GET_USAGE, () => getUsage());
  return { getUsage };
}
