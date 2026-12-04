// Auto-update service glue (SPEC §9 M6.4). The state machine is pure and
// lives in updateModel.ts; everything electron-updater-facing sits behind an
// injectable UpdaterLike so createUpdateService() is fully unit-tested. The
// electron wiring at the bottom is the v8-ignored boundary.

import { app, BrowserWindow, ipcMain } from "electron";
import { IPC } from "../../shared/ipcChannels";
import type { UpdateStatus } from "../../shared/api";
import { applyUpdaterEvent, type UpdaterEvent } from "./updateModel";

/** Shape of electron-updater's autoUpdater that we rely on. */
export interface UpdaterLike {
  autoDownload: boolean;
  on(event: string, cb: (arg?: unknown) => void): void;
  checkForUpdates(): Promise<unknown>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(): void;
}

export interface UpdateServiceDeps {
  updater: UpdaterLike;
  broadcast(next: UpdateStatus): void;
}

export interface UpdateService {
  check(): Promise<UpdateStatus>;
  download(): Promise<UpdateStatus>;
  install(): void;
  getStatus(): UpdateStatus;
}

function messageOf(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

export function createUpdateService(deps: UpdateServiceDeps): UpdateService {
  let status: UpdateStatus = { kind: "idle" };
  const fold = (ev: UpdaterEvent): void => {
    status = applyUpdaterEvent(status, ev);
    deps.broadcast(status);
  };

  deps.updater.autoDownload = false; // user presses "Download", never silent
  deps.updater.on("checking-for-update", () => fold({ type: "checking" }));
  deps.updater.on("update-available", (info) => {
    const i = (info ?? {}) as { version?: string; releaseNotes?: unknown };
    fold({ type: "available", version: i.version ?? "", releaseNotes: i.releaseNotes });
  });
  deps.updater.on("update-not-available", (info) => {
    const i = (info ?? {}) as { version?: string };
    fold({ type: "not-available", version: i.version ?? "" });
  });
  deps.updater.on("download-progress", (p) => {
    fold({ type: "download-progress", percent: Number((p as { percent?: number })?.percent ?? 0) });
  });
  deps.updater.on("update-downloaded", (info) => {
    const i = (info ?? {}) as { version?: string };
    fold({ type: "update-downloaded", version: i.version ?? "" });
  });
  deps.updater.on("error", (e) => fold({ type: "error", message: messageOf(e) }));

  const inFlight = new WeakSet<object>(); // one check/download at a time

  const check = async (): Promise<UpdateStatus> => {
    if (inFlight.has(deps.updater)) return status;
    inFlight.add(deps.updater);
    fold({ type: "checking" });
    try {
      await deps.updater.checkForUpdates();
    } catch (e) {
      fold({ type: "error", message: messageOf(e) });
    } finally {
      inFlight.delete(deps.updater);
    }
    return status;
  };

  const download = async (): Promise<UpdateStatus> => {
    if (status.kind !== "available") return status;
    try {
      await deps.updater.downloadUpdate();
    } catch (e) {
      fold({ type: "error", message: messageOf(e) });
    }
    return status;
  };

  const install = (): void => {
    if (status.kind !== "downloaded") return; // nothing staged
    deps.updater.quitAndInstall();
  };

  return { check, download, install, getStatus: () => status };
}

/* v8 ignore start */ // electron + electron-updater wiring (manual test plan §9.1)

export function registerUpdateIpc(): void {
  const broadcast = (s: UpdateStatus): void => {
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send(IPC.UPDATE_STATUS, s);
    }
  };

  if (!app.isPackaged) {
    // Dev/smoke: no updater, UI just sees a graceful error on demand.
    const unavailable: UpdateStatus = {
      kind: "error",
      message: "Auto-update is only available in packaged builds.",
    };
    ipcMain.handle(IPC.UPDATE_CHECK, () => unavailable);
    ipcMain.handle(IPC.UPDATE_GET_STATUS, () => ({ kind: "idle" }) satisfies UpdateStatus);
    ipcMain.handle(IPC.UPDATE_DOWNLOAD, () => unavailable);
    ipcMain.handle(IPC.UPDATE_INSTALL, () => undefined);
    return;
  }

  // Lazy require keeps this module importable in unit tests without the dep.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { autoUpdater } = require("electron-updater") as { autoUpdater: UpdaterLike };
  const service = createUpdateService({ updater: autoUpdater, broadcast });

  ipcMain.handle(IPC.UPDATE_CHECK, () => service.check());
  ipcMain.handle(IPC.UPDATE_DOWNLOAD, () => service.download());
  ipcMain.handle(IPC.UPDATE_INSTALL, () => service.install());
  ipcMain.handle(IPC.UPDATE_GET_STATUS, () => service.getStatus());

  // First check shortly after boot; failures stay quiet until the user opens
  // Settings (the status line will show the error there).
  setTimeout(() => void service.check(), 8_000);
}

/* v8 ignore stop */
