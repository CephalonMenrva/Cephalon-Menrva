// OS foreground polling (2026-12-21): the overlay's hide-on-unfocus logic
// used to ride entirely on EE.log's WM_ACTIVATEAPP lines — but the game
// flushes that file lazily (live forensics: 37 s of focus/open lines sat in
// the buffer through one whole session), so the overlay could not react in
// time. This poller asks the OS directly on a fixed interval and reports
// focus *changes* only. The probe returns null when it has no opinion (our
// own window is focused, no foreground window, process unidentifiable),
// which must never be treated as a change. Pure over an injected probe —
// 100% coverage; the Win32 FFI probe lives in foregroundWin.ts (syscall
// boundary, v8-ignored, same convention as the scan platform layer).

/** How often the OS foreground window is re-checked. */
export const FOREGROUND_POLL_INTERVAL_MS = 500;

/** true = game foreground, false = another process, null = no opinion. */
export type ForegroundProbe = () => boolean | null;

export interface FocusPollerDeps {
  probe: ForegroundProbe;
  /** Fires only on an actual change (false→true / true→false). */
  onChange: (focused: boolean) => void;
  intervalMs?: number;
}

export interface FocusPoller {
  stop(): void;
  isRunning(): boolean;
}

/**
 * Start the poll. The first answer only seeds the baseline — nothing has
 * changed yet, and the overlay's show-time check covers the "already
 * unfocused when the picker opened" case the change stream cannot see.
 */
export function startFocusPoller(deps: FocusPollerDeps): FocusPoller {
  let last: boolean | null = null;
  let timer: ReturnType<typeof setInterval> | null = setInterval(() => {
    let current: boolean | null;
    try {
      current = deps.probe();
    } catch {
      return; // FFI hiccup: no opinion this tick, try again next interval
    }
    if (current === null) return;
    if (last === null) {
      last = current;
      return;
    }
    if (current === last) return;
    last = current;
    deps.onChange(current);
  }, deps.intervalMs ?? FOREGROUND_POLL_INTERVAL_MS);
  timer.unref(); // never hold the event loop open
  return {
    stop: () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    },
    isRunning: () => timer !== null,
  };
}
