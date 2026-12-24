// Item DB + drop rows service (SPEC §5): loads the bundled resources once,
// serves them over IPC. Paths are injected so the logic is fully unit-testable;
// the electron default is the syscall boundary (v8-ignored).

import path from "node:path";
import { app, ipcMain } from "electron";
import type { ItemDb } from "./itemDb/types";
import { bestFarmSources, indexDropRows, type DropRow } from "./dropData";
import type { RelicDb } from "./relicData";
import { IPC } from "../../shared/ipcChannels";

export interface DataServiceDeps {
  readFile: (p: string) => Promise<string>;
  /** Ordered candidate locations for one bundled resource file. */
  resourceCandidates: (fileName: string) => string[];
}

export interface DataService {
  getItemDb(): Promise<ItemDb>;
  getDropIndex(): Promise<Map<string, DropRow[]>>;
  getRelicDb(): Promise<RelicDb>;
}

/* v8 ignore start */ // packaged vs dev resource layout (verified by smoke)
const defaultDeps = (): DataServiceDeps => ({
  readFile: (p) => import("node:fs/promises").then((fs) => fs.readFile(p, "utf8")),
  resourceCandidates: (fileName) => [
    path.join(process.resourcesPath ?? "", "resources", fileName), // electron-builder extraResources
    path.join(process.resourcesPath ?? "", fileName),
    path.join(app.getAppPath(), "resources", fileName), // dev checkout
  ],
});
/* v8 ignore stop */

export function registerDataService(deps: Partial<DataServiceDeps> = {}): DataService {
  const d: DataServiceDeps = { ...defaultDeps(), ...deps };

  async function loadJsonResource<T>(fileName: string): Promise<T> {
    const tried: string[] = [];
    for (const p of d.resourceCandidates(fileName)) {
      tried.push(p);
      try {
        return JSON.parse(await d.readFile(p)) as T;
      } catch {
        // try next candidate location
      }
    }
    throw new Error(`${fileName} not found (looked in: ${tried.join(", ")})`);
  }

  let dbPromise: Promise<ItemDb> | null = null;
  const getItemDb = (): Promise<ItemDb> => {
    if (dbPromise === null) {
      dbPromise = loadJsonResource<ItemDb>("item-db.json").catch((e) => {
        dbPromise = null; // a retry after fixing the resource must be possible
        throw e;
      });
    }
    return dbPromise;
  };

  let dropPromise: Promise<Map<string, DropRow[]>> | null = null;
  const getDropIndex = (): Promise<Map<string, DropRow[]>> => {
    if (dropPromise === null) {
      dropPromise = loadJsonResource<DropRow[]>("drop-rows.json")
        .then((rows) => indexDropRows(rows))
        .catch((e) => {
          dropPromise = null;
          throw e;
        });
    }
    return dropPromise;
  };

  let relicPromise: Promise<RelicDb> | null = null;
  const getRelicDb = (): Promise<RelicDb> => {
    if (relicPromise === null) {
      relicPromise = loadJsonResource<RelicDb>("relics.json").catch((e) => {
        relicPromise = null;
        throw e;
      });
    }
    return relicPromise;
  };

  ipcMain.handle(IPC.DB_GET_ITEM_DATABASE, async () => getItemDb());
  ipcMain.handle(IPC.DB_GET_DROP_SOURCES, async (_e, name: string, limit?: number) =>
    bestFarmSources(await getDropIndex(), String(name), typeof limit === "number" ? limit : 3),
  );
  ipcMain.handle(IPC.DB_STATUS, async () => {
    const status = {
      itemDb: { ready: false, builtAt: null as string | null, entries: 0 },
      drops: { ready: false, rows: 0 },
      relics: { ready: false, builtAt: null as string | null, tables: 0 },
      error: null as string | null,
    };
    try {
      const db = await getItemDb();
      status.itemDb = { ready: true, builtAt: db.builtAt, entries: db.entries.length };
    } catch (e) {
      status.error = e instanceof Error ? e.message : String(e);
    }
    try {
      status.drops = { ready: true, rows: (await getDropIndex()).size };
    } catch {
      // drop data optional: item DB failing already sets the error
    }
    try {
      // relics.json records its own build stamp — surfaced for the
      // last-updated display (featuresToAdd.md #7).
      const relicDb = await getRelicDb();
      status.relics = { ready: true, builtAt: relicDb.builtAt, tables: relicDb.tables.length };
    } catch {
      // relic data optional too (older bundles without relics.json)
    }
    return status;
  });

  return { getItemDb, getDropIndex, getRelicDb };
}
