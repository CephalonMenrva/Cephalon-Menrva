import { contextBridge, ipcRenderer } from "electron";
import { IPC } from "../shared/ipcChannels";
import type { WfcApi } from "../shared/api";

// v1: minimal bridge proving the wiring; domain APIs land in M2-M4.
const api: WfcApi = {
  ping: () => ipcRenderer.invoke(IPC.APP_PING),
  windowMinimize: () => ipcRenderer.send(IPC.WINDOW_MINIMIZE),
  windowMaximize: () => ipcRenderer.send(IPC.WINDOW_MAXIMIZE),
  windowClose: () => ipcRenderer.send(IPC.WINDOW_CLOSE),
};

contextBridge.exposeInMainWorld("api", api);
