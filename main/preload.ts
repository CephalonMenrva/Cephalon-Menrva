import { contextBridge, ipcRenderer } from "electron";
import { IPC } from "../shared/ipcChannels";
import type { WfcApi } from "../shared/api";

// v1: minimal bridge proving the wiring; domain APIs land in M2-M4.
const api: WfcApi = {
  ping: () => ipcRenderer.invoke(IPC.APP_PING),
};

contextBridge.exposeInMainWorld("api", api);
