// Completion IPC (SPEC M4.1): summary/checklist from the pure engine +
// persisted user overrides (completion-overrides.json). All heavy lifting is
// in completion/engine.ts (100% covered); this layer wires Electron to it.

import path from "node:path";
import { app, ipcMain } from "electron";
import { IPC } from "../../shared/ipcChannels";
import type { ChecklistEntry, CompletionOverrides } from "./types";
import type { ItemDb } from "../data/itemDb/types";
import type { NormalizedInventory } from "../inventory/types";
import { loadJson, saveJsonAtomic, type PersistenceDeps } from "../persistence";
import { buildChecklist, buildExcluded, summarize } from "./engine";
import { EMPTY_OVERRIDES, sanitizeOverrides, toggleExclude, togglePin } from "./overrides";

export interface CompletionServiceDeps {
  getItemDb: () => Promise<ItemDb>;
  getInventory: () => NormalizedInventory | null;
  persistence: PersistenceDeps;
}

export interface CompletionService {
  getChecklist(): Promise<ChecklistEntry[]>;
}

export function registerCompletionIpc(deps: CompletionServiceDeps): CompletionService {
  const overridesPath = (): string =>
    path.join(app.getPath("userData"), "completion-overrides.json");

  let overridesPromise: Promise<CompletionOverrides> | null = null;
  const getOverrides = (): Promise<CompletionOverrides> => {
    if (overridesPromise === null) {
      overridesPromise = (async () => {
        const { data } = await loadJson<unknown>(deps.persistence, overridesPath());
        return sanitizeOverrides(data ?? EMPTY_OVERRIDES);
      })();
    }
    return overridesPromise;
  };

  const setOverrides = async (next: CompletionOverrides): Promise<CompletionOverrides> => {
    overridesPromise = Promise.resolve(next);
    await saveJsonAtomic(deps.persistence, overridesPath(), next);
    return next;
  };

  const compute = async (): Promise<{ db: ItemDb; overrides: CompletionOverrides }> => ({
    db: await deps.getItemDb(),
    overrides: await getOverrides(),
  });

  const getChecklist = async (): Promise<ChecklistEntry[]> => {
    const { db, overrides } = await compute();
    return buildChecklist(db, deps.getInventory(), overrides);
  };

  ipcMain.handle(IPC.COMPLETION_GET_SUMMARY, async () => {
    const { db, overrides } = await compute();
    return summarize(buildChecklist(db, deps.getInventory(), overrides), deps.getInventory());
  });

  ipcMain.handle(IPC.COMPLETION_GET_CHECKLIST, async () => getChecklist());

  ipcMain.handle(IPC.COMPLETION_GET_EXCLUDED, async () => {
    const { db, overrides } = await compute();
    return buildExcluded(db, deps.getInventory(), overrides);
  });

  ipcMain.handle(IPC.COMPLETION_SET_PIN, async (_e, uniqueName: unknown) => {
    const current = await getOverrides();
    return setOverrides(togglePin(current, String(uniqueName)));
  });

  ipcMain.handle(IPC.COMPLETION_SET_EXCLUDE, async (_e, uniqueName: unknown) => {
    const current = await getOverrides();
    return setOverrides(toggleExclude(current, String(uniqueName)));
  });

  return { getChecklist };
}
