// Relic IPC service (SPEC M6.1b): combines the bundled relic tables with the
// live inventory and the completion checklist. All logic is in relics/engine.ts
// (100% covered); this layer only wires Electron to it.

import { ipcMain } from "electron";
import { IPC } from "../../shared/ipcChannels";
import type { ChecklistEntry } from "../completion/types";
import type { RelicTable } from "../data/relicData";
import type { NormalizedInventory } from "../inventory/types";
import { buildRelicView, type RelicView } from "./engine";

export interface RelicServiceDeps {
  getRelicTables: () => Promise<RelicTable[]>;
  getInventory: () => NormalizedInventory | null;
  getChecklist: () => Promise<ChecklistEntry[]>;
}

export function registerRelicIpc(deps: RelicServiceDeps): void {
  ipcMain.handle(IPC.RELICS_GET_VIEW, async (): Promise<RelicView> =>
    buildRelicView(await deps.getRelicTables(), deps.getInventory(), await deps.getChecklist()),
  );
}
