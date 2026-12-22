// Relic-picker overlay window (SPEC M6.3b): a small always-on-top helper
// shown while the in-game relic picker is open, listing what the current
// tier's relics can still yield. Logic here is pure over an injected window
// interface — 100% coverage; the real BrowserWindow glue below is the v8
// ignore boundary (same convention as the scan platform layer).

import path from "node:path";
import { logInfo } from "../log";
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
  /**
   * Relic picker closed. `reason` lands in main.log ("log" = the EE.log
   * close line, "manual" = the overlay's own ✕/Esc, "autohide" = the
   * safety net, "disabled" = the settings toggle) so a slow hide is
   * diagnosable after the fact.
   */
  onClose(reason?: "log" | "manual" | "autohide" | "disabled"): void;
  /** Settings toggle: false hides the window if it is currently visible. */
  setEnabled(on: boolean): void;
  /**
   * 2026-12-21: build the (hidden) window at startup so the first picker
   * open shows instantly instead of paying window-creation + page-load.
   * Idempotent; the lazy path in onOpen still covers a missed prewarm.
   */
  prewarm(): void;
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

  const onClose = (reason: "log" | "manual" | "autohide" | "disabled" = "log"): void => {
    clearHideTimer();
    if (win !== null && !win.destroyed()) {
      win.hide();
      logInfo("overlay", `hidden (reason: ${reason})`);
    } else {
      logInfo("overlay", `close (${reason}): nothing to hide`);
    }
  };

  const ensureWin = (): OverlayWin => {
    if (win === null || win.destroyed()) {
      win = deps.createWindow();
    }
    return win;
  };

  const onOpen = (tier: string | null): void => {
    if (!enabled) {
      logInfo("overlay", "picker open ignored (overlay disabled in settings)");
      return;
    }
    const w = ensureWin();
    w.send({ kind: "open", tier });
    w.show();
    logInfo("overlay", `shown (picker open, tier: ${tier ?? "unknown"})`);
    clearHideTimer();
    hideTimer = setTimeout(() => onClose("autohide"), deps.autoHideMs ?? OVERLAY_AUTO_HIDE_MS);
    hideTimer.unref(); // never hold the event loop open
  };

  const setEnabled = (on: boolean): void => {
    enabled = on;
    if (!on) onClose("disabled");
  };

  const stop = (): void => {
    clearHideTimer();
    if (win !== null && !win.destroyed()) win.destroy();
    win = null;
    logInfo("overlay", "stopped");
  };

  const prewarm = (): void => {
    ensureWin();
    logInfo("overlay", "prewarmed (window created hidden)");
  };

  return { onOpen, onClose, setEnabled, prewarm, stop };
}

/* v8 ignore start */ // Electron window glue (syscall boundary)
const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;

/** Debounce for persisting a dragged position (fires continuously). */
const BOUNDS_SAVE_DEBOUNCE_MS = 300;

/** Read the last dragged position; junk/missing -> null (use the default). */
function readSavedBounds(file: string): { x: number; y: number } | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const raw = JSON.parse(require("node:fs").readFileSync(file, "utf8")) as {
      x?: unknown;
      y?: unknown;
    };
    if (
      typeof raw?.x === "number" &&
      Number.isFinite(raw.x) &&
      typeof raw.y === "number" &&
      Number.isFinite(raw.y)
    ) {
      return { x: raw.x, y: raw.y };
    }
  } catch {
    // missing/corrupt file: fall through to the default position
  }
  return null;
}

export function makeOverlayWindow(): OverlayWin {
  // Lazy require keeps this module importable in unit tests without electron.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { app, BrowserWindow, screen } = require("electron") as typeof import("electron");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require("node:fs") as typeof import("node:fs");
  const wa = screen.getPrimaryDisplay().workArea;
  const width = 420;
  const height = 540;
  // 2026-12-20: transparent frameless panel + a position the player can drag
  // anywhere once (persisted), instead of a fixed top-right box. Keep at
  // least ~120px on screen when the saved spot is stale (monitor reshuffle).
  const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
  const boundsPath = path.join(app.getPath("userData"), "overlay-bounds.json");
  const saved = readSavedBounds(boundsPath);
  // Default (2026-12-21): back where the old v0.6.0 corner panel sat
  // (right edge - 24px, top + 48px), nudged 5% of the work-area height down.
  const x = saved
    ? clamp(saved.x, wa.x - width + 120, wa.x + wa.width - 120)
    : wa.x + wa.width - width - 24;
  const y = saved
    ? clamp(saved.y, wa.y - 8, wa.y + wa.height - 80)
    : wa.y + 48 + Math.round(wa.height * 0.05);
  const win = new BrowserWindow({
    width,
    height,
    x,
    y,
    frame: false,
    show: false,
    transparent: true,
    backgroundColor: "#00000000",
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
  logInfo(
    "overlay",
    `window created at (${x}, ${y}) (${saved ? "saved position" : "default position"})`,
  );
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  win.on("moved", () => {
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try {
        const { x: mx, y: my } = win.getBounds();
        fs.writeFileSync(boundsPath, JSON.stringify({ x: mx, y: my }), "utf8");
      } catch {
        // best effort only: the default position is fine on next start
      }
    }, BOUNDS_SAVE_DEBOUNCE_MS);
  });
  // Buffer the first open event: the window is created and shown the moment
  // the picker line arrives, long before this page can subscribe.
  let ready = false;
  let pending: OverlayEvent | null = null;
  win.webContents.on("did-finish-load", () => {
    ready = true;
    logInfo("overlay", "renderer ready");
    if (pending !== null) {
      logInfo("overlay", `replaying buffered event (${pending.kind})`);
      win.webContents.send(IPC.OVERLAY_EVENT, pending);
      pending = null;
    }
  });
  // 2026-12-21: a failed/stalled page load used to leave the prewarmed
  // window blank forever (open events buffered, ✕ never clickable) — the
  // "overlay takes a whole minute to appear" symptom. Log every failure and
  // retry the load a few times before giving up.
  const loadOverlayPage = (): void => {
    if (DEV_SERVER_URL) {
      void win.loadURL(`${DEV_SERVER_URL}?overlay=1`);
    } else {
      void win.loadFile(path.join(__dirname, "../../../renderer/index.html"), {
        query: { overlay: "1" },
      });
    }
  };
  let loadRetries = 0;
  win.webContents.on("did-fail-load", (_e, code, desc, _url, isMainFrame) => {
    if (!isMainFrame || win.isDestroyed()) return;
    logInfo("overlay", `renderer load failed (${code} ${desc})`);
    if (loadRetries < 3) {
      loadRetries++;
      setTimeout(() => {
        if (!win.isDestroyed()) loadOverlayPage();
      }, 1_000);
    }
  });
  win.webContents.on("render-process-gone", (_e, details) => {
    logInfo("overlay", `renderer process gone (${details.reason})`);
  });
  loadOverlayPage();
  return {
    show: () => win.showInactive(), // never steal focus from the game
    hide: () => win.hide(),
    destroyed: () => win.isDestroyed(),
    destroy: () => win.destroy(),
    send: (ev) => {
      if (ready) win.webContents.send(IPC.OVERLAY_EVENT, ev);
      else {
        pending = ev; // replayed on did-finish-load
        logInfo("overlay", `event buffered, renderer not ready yet (${ev.kind})`);
      }
    },
  };
}
/* v8 ignore stop */
