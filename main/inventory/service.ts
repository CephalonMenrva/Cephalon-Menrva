// Main-process inventory state + IPC wiring (SPEC M3.2). Import paths run
// through the tested service; persistence goes through main/persistence.ts.

import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { readFile as fsRead, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { InventoryStatus } from "../../shared/api";
import { IPC } from "../../shared/ipcChannels";
import { importInventoryFile } from "./importService";
import { loadJson, saveJsonAtomic, type PersistenceFs } from "../persistence";
import {
  serializeInventory,
  type NormalizedInventory,
  type SerializedInventory,
} from "./types";

const IMPORT_FILTERS = [{ name: "Inventory", extensions: ["json", "dat"] }];

export function registerInventoryIpc(): void {
  let status: InventoryStatus = { kind: "none" };
  let loaded = false;

  const fs: PersistenceFs = {
    write: async (p, data) => {
      await writeFile(p, data);
    },
    rename: (from, to) => rename(from, to),
    read: (p) => fsRead(p, "utf8"),
  };
  const deps = { fs, now: () => new Date() };
  const dataPath = () => path.join(app.getPath("userData"), "inventory.json");

  const setStatus = (next: InventoryStatus): void => {
    status = next;
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send(IPC.INVENTORY_STATUS_UPDATED, next);
    }
  };

  const ensureLoaded = async (): Promise<void> => {
    if (loaded) return;
    loaded = true;
    const { data } = await loadJson<SerializedInventory>(deps, dataPath());
    if (data)
      status = {
        kind: "imported",
        items: data.entries.length,
        path: data.rawPath,
        at: data.fetchedAt,
      };
  };

  ipcMain.handle(IPC.INVENTORY_GET_STATUS, async () => {
    await ensureLoaded();
    return status;
  });

  ipcMain.handle(IPC.INVENTORY_IMPORT_FILE, async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: "Import inventory",
      filters: IMPORT_FILTERS,
      properties: ["openFile"],
    });
    if (canceled || filePaths.length === 0) return { kind: "canceled" } satisfies InventoryStatus;

    try {
      const inv: NormalizedInventory = await importInventoryFile(filePaths[0], {
        fetchedAt: new Date().toISOString(),
        readFile: async (p) => new Uint8Array(await fsRead(p)),
      });
      await saveJsonAtomic(deps, dataPath(), serializeInventory(inv));
      loaded = true;
      const next: InventoryStatus = {
        kind: "imported",
        items: inv.entries.size,
        path: inv.rawPath,
        at: inv.fetchedAt,
      };
      setStatus(next);
      return next;
    } catch (err) {
      const failed: InventoryStatus = {
        kind: "error",
        message: err instanceof Error ? err.message : String(err),
      };
      setStatus(failed);
      return failed;
    }
  });
}
