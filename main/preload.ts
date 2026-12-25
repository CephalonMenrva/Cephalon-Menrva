import { contextBridge, ipcRenderer } from "electron";
// NOTE: preload is BUNDLED into a single file by vite.preload.config.ts
// (sandboxed preloads cannot require local files). Keep imports small.
import { IPC } from "../shared/ipcChannels";
import type { WfcApi } from "../shared/api";

const api: WfcApi = {
  ping: () => ipcRenderer.invoke(IPC.APP_PING),
  windowMinimize: () => ipcRenderer.send(IPC.WINDOW_MINIMIZE),
  windowMaximize: () => ipcRenderer.send(IPC.WINDOW_MAXIMIZE),
  windowClose: () => ipcRenderer.send(IPC.WINDOW_CLOSE),
  openExternal: (url) => ipcRenderer.invoke(IPC.OPEN_EXTERNAL, url),
  showLog: () => ipcRenderer.invoke(IPC.LOG_SHOW),
  exportLog: () => ipcRenderer.invoke(IPC.LOG_EXPORT),
  getInventoryStatus: () => ipcRenderer.invoke(IPC.INVENTORY_GET_STATUS),
  importInventory: () => ipcRenderer.invoke(IPC.INVENTORY_IMPORT_FILE),
  exportInventory: () => ipcRenderer.invoke(IPC.INVENTORY_EXPORT),
  refreshInventory: () => ipcRenderer.invoke(IPC.INVENTORY_REFRESH),
  clearInventory: () => ipcRenderer.invoke(IPC.INVENTORY_CLEAR),
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  setSettings: (next) => ipcRenderer.invoke(IPC.SETTINGS_SET, next),
  setOverlayHotkey: (combo) => ipcRenderer.invoke(IPC.OVERLAY_HOTKEY_SET, combo),
  getItemDatabase: () => ipcRenderer.invoke(IPC.DB_GET_ITEM_DATABASE),
  getDropSources: (name, limit) => ipcRenderer.invoke(IPC.DB_GET_DROP_SOURCES, name, limit),
  getDatabaseStatus: () => ipcRenderer.invoke(IPC.DB_STATUS),
  getCompletionSummary: () => ipcRenderer.invoke(IPC.COMPLETION_GET_SUMMARY),
  getCompletionChecklist: () => ipcRenderer.invoke(IPC.COMPLETION_GET_CHECKLIST),
  getCompletionExcluded: () => ipcRenderer.invoke(IPC.COMPLETION_GET_EXCLUDED),
  setCompletionPin: (uniqueName) => ipcRenderer.invoke(IPC.COMPLETION_SET_PIN, uniqueName),
  setCompletionExclude: (uniqueName) => ipcRenderer.invoke(IPC.COMPLETION_SET_EXCLUDE, uniqueName),
  getCraftingUsage: () => ipcRenderer.invoke(IPC.CRAFTING_GET_USAGE),
  getRelicView: () => ipcRenderer.invoke(IPC.RELICS_GET_VIEW),
  onInventoryStatus: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, status: unknown) =>
      cb(status as Parameters<typeof cb>[0]);
    ipcRenderer.on(IPC.INVENTORY_STATUS_UPDATED, listener);
    return () => ipcRenderer.removeListener(IPC.INVENTORY_STATUS_UPDATED, listener);
  },
  onOverlayEvent: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, ev: unknown) =>
      cb(ev as Parameters<typeof cb>[0]);
    ipcRenderer.on(IPC.OVERLAY_EVENT, listener);
    return () => ipcRenderer.removeListener(IPC.OVERLAY_EVENT, listener);
  },
  hideOverlay: () => ipcRenderer.send(IPC.OVERLAY_HIDE),
  prefetchIcons: () => ipcRenderer.invoke(IPC.ICONS_PREFETCH),
  clearIconCache: () => ipcRenderer.invoke(IPC.ICONS_CLEAR_CACHE),
  onIconPrefetchProgress: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, p: unknown) =>
      cb(p as Parameters<typeof cb>[0]);
    ipcRenderer.on(IPC.ICONS_PREFETCH_PROGRESS, listener);
    return () => ipcRenderer.removeListener(IPC.ICONS_PREFETCH_PROGRESS, listener);
  },
  checkForUpdates: () => ipcRenderer.invoke(IPC.UPDATE_CHECK),
  downloadUpdate: () => ipcRenderer.invoke(IPC.UPDATE_DOWNLOAD),
  installUpdate: () => void ipcRenderer.invoke(IPC.UPDATE_INSTALL),
  getUpdateStatus: () => ipcRenderer.invoke(IPC.UPDATE_GET_STATUS),
  onUpdateStatus: (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, s: unknown) =>
      cb(s as Parameters<typeof cb>[0]);
    ipcRenderer.on(IPC.UPDATE_STATUS, listener);
    return () => ipcRenderer.removeListener(IPC.UPDATE_STATUS, listener);
  },
};

contextBridge.exposeInMainWorld("api", api);
