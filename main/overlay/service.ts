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

/**
 * 2026-12-21: brief unfocus (quick alt-tab check) should not blink the
 * overlay away — hide only if the game is still unfocused after this.
 */
export const OVERLAY_UNFOCUS_GRACE_MS = 2_000;

/**
 * EE.log flushes the picker's close line shortly *after* the game regains
 * focus (live forensics: +2.4 s). Wait this long on re-focus so a picker
 * closed while we were away hides for good instead of flashing a stale
 * panel back on screen.
 */
export const OVERLAY_REFOCUS_SETTLE_MS = 2_500;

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
  /**
   * 2026-12-21: current OS-level answer to "is the game the foreground
   * app?" (true/false), or null when unknown. Consulted right after a show:
   * a picker line that arrives while the game is *already* unfocused (EE.log
   * flushes lazily, and the foreground poller only reports changes) must not
   * leave the panel floating over the desktop — the same grace-hide as a
   * fresh unfocus event then applies.
   */
  isGameFocusedNow?: () => boolean | null;
}

export interface OverlayAccess {
  /** Relic picker opened (tier = void mission era or null when unknown). */
  onOpen(tier: string | null): void;
  /**
   * Relic picker closed. `reason` lands in main.log ("log" = the EE.log
   * close line, "manual" = the overlay's own ✕/Esc, "autohide" = the
   * safety net, "unfocused" = the game lost focus, "disabled" = the
   * settings toggle) so a slow hide is diagnosable after the fact.
   */
  onClose(reason?: "log" | "manual" | "autohide" | "unfocused" | "disabled"): void;
  /** Settings toggle: false hides the window if it is currently visible. */
  setEnabled(on: boolean): void;
  /**
   * 2026-12-21: game-window focus flips (EE.log `WM_ACTIVATEAPP`, or the
   * Windows foreground poll — both feed this, idempotently). false = the
   * game lost focus → step aside after a short grace period (the "overlay
   * floated over my desktop while I was alt-tabbed away" fix); true = focus
   * returned → re-show after a settle delay, but only if the overlay was
   * visible when focus was lost — the close line lands during the settle
   * window and cancels the re-show if the picker is gone.
   */
  onGameFocus(focused: boolean): void;
  /**
   * Build the (hidden) window at startup so the first picker open shows
   * instantly instead of paying window-creation + page-load. Idempotent;
   * the lazy path in onOpen still covers a missed prewarm.
   */
  prewarm(): void;
  /**
   * 2026-12-22: global-hotkey toggle (2026-12-25: user-configurable,
   * default Ctrl+Alt+Space — the old Ctrl+Shift+Space clashed with
   * Warframe's keybinds). EE.log's flush lag
   * (20+ s observed live) makes the automatic picker-open signal too slow
   * for "show it now", so one keystroke shows/hides the prewarmed panel
   * instantly while the game keeps focus. Manual intent always wins over
   * the automatic focus reactions pending at that moment. No-op (logged)
   * while the overlay is disabled in settings.
   */
  toggleManual(): void;
  /** App shutdown. */
  stop(): void;
}

export function registerOverlay(deps: OverlayDeps): OverlayAccess {
  let win: OverlayWin | null = null;
  let enabled = true;
  /** We believe the window is on screen (show()/hide() bookkeeping). */
  let visible = false;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let unfocusTimer: ReturnType<typeof setTimeout> | null = null;
  let refocusTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Hidden because the game lost focus while the picker was open: candidate
   * for a re-show when focus returns (cancelled by any onClose in between).
   */
  let hiddenByFocus = false;
  /**
   * 2026-12-22: tier from the most recent picker-open line, remembered so a
   * manual (hotkey) show can list it right away — the EE.log line for the
   * current visit may not have flushed yet. Null until the first open line
   * (the renderer then falls back to the era chips).
   */
  let lastTier: string | null = null;

  const clearHideTimer = (): void => {
    if (hideTimer !== null) clearTimeout(hideTimer);
    hideTimer = null;
  };

  const clearFocusTimers = (): void => {
    if (unfocusTimer !== null) clearTimeout(unfocusTimer);
    unfocusTimer = null;
    if (refocusTimer !== null) clearTimeout(refocusTimer);
    refocusTimer = null;
  };

  const scheduleAutoHide = (): void => {
    clearHideTimer();
    hideTimer = setTimeout(() => onClose("autohide"), deps.autoHideMs ?? OVERLAY_AUTO_HIDE_MS);
    hideTimer.unref(); // never hold the event loop open
  };

  const onClose = (
    reason: "log" | "manual" | "autohide" | "unfocused" | "disabled" = "log",
  ): void => {
    clearHideTimer();
    clearFocusTimers(); // a closed picker must not re-show on refocus
    hiddenByFocus = false;
    visible = false;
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

  /**
   * The one way the panel comes on screen (picker-open line or hotkey):
   * send the open event, show without stealing focus, restart the safety
   * net, and supersede any pending automatic focus reaction — a manual show
   * is explicit intent.
   */
  const showOverlay = (tier: string | null, source: string): void => {
    clearFocusTimers();
    hiddenByFocus = false;
    const w = ensureWin();
    w.send({ kind: "open", tier });
    w.show();
    visible = true;
    logInfo("overlay", `shown (${source}, tier: ${tier ?? "unknown"})`);
    scheduleAutoHide();
    // Show-time focus check (2026-12-21): if the game was already unfocused
    // when this arrived, run the same grace-hide a fresh unfocus event would
    // — the poller alone would see no *change* to react to.
    if (deps.isGameFocusedNow?.() === false) onGameFocus(false);
  };

  const onOpen = (tier: string | null): void => {
    if (!enabled) {
      logInfo("overlay", "picker open ignored (overlay disabled in settings)");
      return;
    }
    lastTier = tier; // authoritative for this visit, even when it is unknown
    showOverlay(tier, "picker open");
  };

  const toggleManual = (): void => {
    if (!enabled) {
      logInfo("overlay", "hotkey toggle ignored (overlay disabled in settings)");
      return;
    }
    if (visible) {
      logInfo("overlay", "hotkey toggle: hiding");
      onClose("manual");
    } else {
      showOverlay(lastTier, "hotkey toggle");
    }
  };

  const onGameFocus = (focused: boolean): void => {
    if (focused) {
      if (unfocusTimer !== null) {
        // Returned within the grace period: nothing was hidden, nothing to do.
        clearTimeout(unfocusTimer);
        unfocusTimer = null;
        return;
      }
      if (!hiddenByFocus || win === null || win.destroyed() || !enabled) {
        hiddenByFocus = false;
        return;
      }
      if (refocusTimer !== null) clearTimeout(refocusTimer);
      logInfo(
        "overlay",
        `focus returned; re-show in ${OVERLAY_REFOCUS_SETTLE_MS}ms if the picker is still open`,
      );
      refocusTimer = setTimeout(() => {
        refocusTimer = null;
        if (!hiddenByFocus || win === null || win.destroyed() || !enabled) return;
        hiddenByFocus = false;
        visible = true;
        win.show(); // renderer kept the list; just bring the panel back
        logInfo("overlay", "re-shown (game refocused, picker still open)");
        scheduleAutoHide(); // safety net in case the close line was missed
      }, OVERLAY_REFOCUS_SETTLE_MS);
      refocusTimer.unref();
      return;
    }
    // Game lost focus: cancel any pending re-show, then step aside.
    if (refocusTimer !== null) {
      clearTimeout(refocusTimer);
      refocusTimer = null;
    }
    if (!visible || unfocusTimer !== null) return; // nothing on screen / queued
    logInfo(
      "overlay",
      `game lost focus; hiding in ${OVERLAY_UNFOCUS_GRACE_MS}ms unless it returns`,
    );
    unfocusTimer = setTimeout(() => {
      unfocusTimer = null;
      onClose("unfocused");
      hiddenByFocus = true; // set after: onClose clears it for every other reason
    }, OVERLAY_UNFOCUS_GRACE_MS);
    unfocusTimer.unref();
  };

  const setEnabled = (on: boolean): void => {
    enabled = on;
    if (!on) onClose("disabled");
  };

  const stop = (): void => {
    clearHideTimer();
    clearFocusTimers();
    hiddenByFocus = false;
    visible = false;
    if (win !== null && !win.destroyed()) win.destroy();
    win = null;
    logInfo("overlay", "stopped");
  };

  const prewarm = (): void => {
    // Every settings write re-arms this (era chips, filters, toggles): stay
    // silent once the window exists — main.log used to fill with duplicates.
    if (win !== null && !win.destroyed()) return;
    ensureWin();
    logInfo("overlay", "prewarmed (window created hidden)");
  };

  return { onOpen, onClose, setEnabled, onGameFocus, prewarm, toggleManual, stop };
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
  // (right edge - 24px, top + 48px), nudged down; 2026-12-22: 6% of the
  // work-area height ("just 1% more" than the original 5%).
  const x = saved
    ? clamp(saved.x, wa.x - width + 120, wa.x + wa.width - 120)
    : wa.x + wa.width - width - 24;
  const y = saved
    ? clamp(saved.y, wa.y - 8, wa.y + wa.height - 80)
    : wa.y + 48 + Math.round(wa.height * 0.06);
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
