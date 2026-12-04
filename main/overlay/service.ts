// Relic-picker overlay window (SPEC M6.3b): a small always-on-top helper
// shown while the in-game relic picker is open, listing what the current
// tier's relics can still yield. Logic here is pure over an injected window
// interface — 100% coverage; the real BrowserWindow glue below is the v8
// ignore boundary (same convention as the scan platform layer).

import path from "node:path";
import { IPC } from "../../shared/ipcChannels";
import type { OverlayEvent } from "../../shared/api";

/** Safety net: if the EE.log close line is missed, hide after this long. */
export const OVERLAY_AUTO_HIDE_MS = 120_000;

/** What the service drives; the real implementation is a BrowserWindow. */
export interface OverlayWin {
  show(): void;
  hide(): void;
  destroyed(): boolean;
  destroy(): void;
  send(ev: OverlayEvent): void;
}

export interface OverlayDeps {
  /** Lazily build the real overlay window (production glue, v8-ignored). */
  createWindow: () => OverlayWin;
  autoHideMs?: number;
}

export interface OverlayAccess {
  /** Relic picker opened (tier = void mission era or null when unknown). */
  onOpen(tier: string | null): void;
  /** Relic picker closed. */
  onClose(): void;
  /** Settings toggle: false hides the window if it is currently visible. */
  setEnabled(on: boolean): void;
  /** App shutdown. */
  stop(): void;
}

export function registerOverlay(deps: OverlayDeps): OverlayAccess {
  let win: OverlayWin | null = null;
  let enabled = true;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;

  const clearHideTimer = (): void => {
    if (hideTimer !== null) clearTimeout(hideTimer);
    hideTimer = null;
  };

  const onClose = (): void => {
    clearHideTimer();
    if (win !== null && !win.destroyed()) win.hide();
  };

  const ensureWin = (): OverlayWin => {
    if (win === null || win.destroyed()) {
      win = deps.createWindow();
    }
    return win;
  };

  const onOpen = (tier: string | null): void => {
    if (!enabled) return;
    const w = ensureWin();
    w.send({ kind: "open", tier });
    w.show();
    clearHideTimer();
    hideTimer = setTimeout(onClose, deps.autoHideMs ?? OVERLAY_AUTO_HIDE_MS);
    hideTimer.unref(); // never hold the event loop open
  };

  const setEnabled = (on: boolean): void => {
    enabled = on;
    if (!on) onClose();
  };

  const stop = (): void => {
    clearHideTimer();
    if (win !== null && !win.destroyed()) win.destroy();
    win = null;
  };

  return { onOpen, onClose, setEnabled, stop };
}

/* v8 ignore start */ // Electron window glue (syscall boundary)
const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

export function makeOverlayWindow(): OverlayWin {
  // Lazy require keeps this module importable in unit tests without electron.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { BrowserWindow, screen } = require("electron") as typeof import("electron");
  const wa = screen.getPrimaryDisplay().workArea;
  const width = 340;
  const height = 460;
  const win = new BrowserWindow({
    width,
    height,
    x: wa.x + wa.width - width - 24,
    y: wa.y + 48,
    frame: false,
    show: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    title: "Cephalon Menrva relic helper",
    webPreferences: {
      preload: path.join(__dirname, "..", "preload.js"), // dist/electron/main/preload.js
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setAlwaysOnTop(true, "screen-saver");
  // Buffer the first open event: the window is created and shown the moment
  // the picker line arrives, long before this page can subscribe.
  let ready = false;
  let pending: OverlayEvent | null = null;
  win.webContents.on("did-finish-load", () => {
    ready = true;
    if (pending !== null) {
      win.webContents.send(IPC.OVERLAY_EVENT, pending);
      pending = null;
    }
  });
  if (DEV_SERVER_URL) {
    void win.loadURL(`${DEV_SERVER_URL}?overlay=1`);
  } else {
    void win.loadFile(path.join(__dirname, "../../../renderer/index.html"), {
      query: { overlay: "1" },
    });
  }
  return {
    show: () => win.showInactive(), // never steal focus from the game
    hide: () => win.hide(),
    destroyed: () => win.isDestroyed(),
    destroy: () => win.destroy(),
    send: (ev) => {
      if (ready) win.webContents.send(IPC.OVERLAY_EVENT, ev);
      else pending = ev; // replayed on did-finish-load
    },
  };
}
/* v8 ignore stop */
