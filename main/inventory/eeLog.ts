// EE.log login watcher (SPEC M6.2): tail-follows the game log and reports
// "MainMenu::LoginDone result=true" once per login, so the inventory service
// refreshes when you log in instead of waiting for the auto-refresh timer.
// Pure state machine over injected fs/time — 100% coverage; the real
// readFileSync default is the syscall boundary (v8-ignored).

import { readFileSync } from "node:fs";
import {
  freshPickerSession,
  handlePickerLine,
  parseGameFocus,
  type PickerEvents,
  type PickerSessionState,
} from "./eeLogPicker";

/** WFHelper-proven marker of a finished login (EE.log, framework thread). */
export const LOGIN_COMPLETE_PATTERN = /\bMainMenu::LoginDone result=true\b/;

/** The line can repeat (reconnects, menu re-entry): fire once per window. */
export const LOGIN_DEDUPE_MS = 30_000;

/** EE.log flushes lazily; a 500 ms tail poll is well within "on login". */
export const POLL_INTERVAL_MS = 500;

export function isLoginCompleteLine(line: string): boolean {
  return LOGIN_COMPLETE_PATTERN.test(line);
}

export interface EeFs {
  /** Current whole-file text, or null when missing/unreadable. */
  read: (path: string) => string | null;
}

/* v8 ignore start */ // the real file read (syscall boundary)
const realEeFs: EeFs = {
  read: (p) => {
    try {
      return readFileSync(p, "utf8");
    } catch {
      return null;
    }
  },
};
/* v8 ignore stop */

export interface TailState {
  /** Characters already consumed from the file. */
  offset: number;
  /** Incomplete trailing line carried to the next poll. */
  remainder: string;
  /** Last fired login stamp; negative = never (first login always allowed). */
  lastLoginAt: number;
}

export function freshTailState(): TailState {
  return { offset: 0, remainder: "", lastLoginAt: -LOGIN_DEDUPE_MS };
}

/** One poll: read the file, slice the new tail, dispatch deduped logins. */
export function pollEeLog(
  state: TailState,
  filePath: string,
  fs: EeFs,
  onLogin: () => void,
  now: number,
  picker?: { session: PickerSessionState; events: PickerEvents },
  onGameFocus?: (focused: boolean) => void,
): void {
  const text = fs.read(filePath);
  if (text === null) return; // game not running yet (or log vanished)
  if (text.length < state.offset) {
    // log rewritten by a game restart: read the fresh file from the start
    state.offset = 0;
    state.remainder = "";
  }
  const lines = (state.remainder + text.slice(state.offset)).split("\n");
  state.remainder = lines[lines.length - 1];
  lines.length -= 1;
  state.offset = text.length;
  for (const raw of lines) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (onGameFocus !== undefined) {
      const focused = parseGameFocus(line);
      if (focused !== null) onGameFocus(focused);
    }
    if (picker) handlePickerLine(picker.session, line, now, picker.events);
    if (!isLoginCompleteLine(line)) continue;
    if (now - state.lastLoginAt < LOGIN_DEDUPE_MS) continue;
    state.lastLoginAt = now;
    onLogin();
  }
}

export interface WatcherOptions {
  eeLogPath: string | null;
  onLogin: () => void;
  /** M6.3: relic picker open/close events (tier = active void mission tag). */
  onPickerOpen?: (tier: string | null) => void;
  onPickerClose?: () => void;
  /**
   * 2026-12-21: game-window focus flips (WM_ACTIVATEAPP). The overlay hides
   * when the game loses focus and re-shows on return if it was open — the
   * "overlay sat on top of my desktop while I was away" fix.
   */
  onGameFocus?: (focused: boolean) => void;
  fs?: EeFs;
  now?: () => number;
  intervalMs?: number;
}

/**
 * Tail-follow from EOF — an old login line already in the log must not
 * trigger a refresh at app start. Returns stop().
 */
export function startEeLogWatcher(opts: WatcherOptions): () => void {
  const p = opts.eeLogPath;
  if (p === null) return () => {};
  const fs = opts.fs ?? realEeFs;
  const now = opts.now ?? Date.now;
  const seen = fs.read(p);
  const state: TailState = { ...freshTailState(), offset: seen === null ? 0 : seen.length };
  const picker =
    opts.onPickerOpen || opts.onPickerClose
      ? {
          session: freshPickerSession(),
          events: {
            onOpen: (tier: string | null) => opts.onPickerOpen?.(tier),
            onClose: () => opts.onPickerClose?.(),
          },
        }
      : undefined;
  const id = setInterval(
    () => pollEeLog(state, p, fs, opts.onLogin, now(), picker, opts.onGameFocus),
    opts.intervalMs ?? POLL_INTERVAL_MS,
  );
  id.unref(); // never hold the event loop open
  return () => clearInterval(id);
}
