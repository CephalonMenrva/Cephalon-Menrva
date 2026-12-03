import { contextBridge, ipcRenderer } from "electron";
import { IPC } from "../shared/ipcChannels";
import type { WfcApi } from "../shared/api";

const api: WfcApi = {
  ping: () => ipcRenderer.invoke(IPC.APP_PING),
  windowMinimize: () => ipcRenderer.send(IPC.WINDOW_MINIMIZE),
  windowMaximize: () => ipcRenderer.send(IPC.WINDOW_MAXIMIZE),
  windowClose: () => ipcRenderer.send(IPC.WINDOW_CLOSE),
  getInventoryStatus: () => ipcRenderer.invoke(IPC.INVENTORY_GET_STATUS),
  importInventory: () => ipcRenderer.invoke(IPC.INVENTORY_IMPORT_FILE),
  refreshInventory: () => ipcRenderer.invoke(IPC.INVENTORY_REFRESH),
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  setSettings: (next) => ipcRenderer.invoke(IPC.SETTINGS_SET, next),
  onInventoryStatus: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, status: unknown) =>
      cb(status as Parameters<typeof cb>[0]);
    ipcRenderer.on(IPC.INVENTORY_STATUS_UPDATED, listener);
    return () => ipcRenderer.removeListener(IPC.INVENTORY_STATUS_UPDATED, listener);
  },
};

contextBridge.exposeInMainWorld("api", api);
