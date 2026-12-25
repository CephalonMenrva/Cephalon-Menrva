// Overlay toggle hotkey manager (2026-12-25): keeps exactly one global
// accelerator registered for overlay.toggleManual, re-registered whenever
// the setting changes. Pure over an injected shortcut driver — main.ts hands
// it electron's globalShortcut — so every branch is unit-testable without
// the OS (100% coverage convention, same as the overlay service).

import { formatHotkey, parseHotkey, type OverlayHotkeyResult } from "../../shared/hotkey";
import { logInfo } from "../log";

/** The slice of electron's globalShortcut the manager needs. */
export interface ShortcutDriver {
  /** False when the OS/another app already owns the combo. */
  register(accel: string, handler: () => void): boolean;
  unregister(accel: string): boolean;
}

export interface HotkeyManagerDeps {
  shortcut: ShortcutDriver;
  /** What a press does (wired to overlay.toggleManual in main.ts). */
  onToggle: () => void;
}

export interface HotkeyManager {
  /**
   * Validate + (re-)register. The previous combo is only unregistered after
   * the new one registers successfully, so a taken/rejected combo never
   * leaves the app without its hotkey.
   */
  set(combo: string): OverlayHotkeyResult;
  /** The currently registered accelerator (null before the first success). */
  current(): string | null;
}

export function createHotkeyManager(deps: HotkeyManagerDeps): HotkeyManager {
  let current: string | null = null;

  const set = (combo: string): OverlayHotkeyResult => {
    const parsed = parseHotkey(combo);
    if (parsed === null) {
      logInfo("overlay", `hotkey rejected (not a valid combo: "${combo}")`);
      return { ok: false, reason: "invalid" };
    }
    const accel = formatHotkey(parsed.mods, parsed.key);
    if (accel === current) return { ok: true, hotkey: accel }; // already live
    if (!deps.shortcut.register(accel, deps.onToggle)) {
      logInfo("overlay", `hotkey ${accel} registration failed (combo taken)`);
      return { ok: false, reason: "taken" };
    }
    const prev = current;
    current = accel;
    if (prev !== null) deps.shortcut.unregister(prev);
    logInfo(
      "overlay",
      `hotkey ${prev === null ? "registered" : "changed"}: ${prev ?? "none"} -> ${accel}`,
    );
    return { ok: true, hotkey: accel };
  };

  return { set, current: () => current };
}
