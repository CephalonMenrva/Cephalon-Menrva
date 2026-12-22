import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FOREGROUND_POLL_INTERVAL_MS,
  startFocusPoller,
  type ForegroundProbe,
} from "../../main/overlay/focusPoller";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** Probe answering from a mutable slot; `failures` makes the first N calls throw. */
function scriptedProbe(
  initial: boolean | null,
  failures = 0,
): {
  probe: ForegroundProbe;
  set: (v: boolean | null) => void;
  calls: () => number;
} {
  let value: boolean | null = initial;
  let remaining = failures;
  let count = 0;
  return {
    probe: () => {
      count++;
      if (remaining-- > 0) throw new Error("FFI hiccup");
      return value;
    },
    set: (v: boolean | null) => {
      value = v;
    },
    calls: () => count,
  };
}

describe("OS foreground poller (2026-12-21)", () => {
  it("the first answer only seeds the baseline — nothing has changed yet", () => {
    const changes: boolean[] = [];
    const p = scriptedProbe(true);
    const poller = startFocusPoller({
      probe: p.probe,
      onChange: (f) => changes.push(f),
      intervalMs: 100,
    });
    vi.advanceTimersByTime(100);
    expect(p.calls()).toBe(1);
    expect(changes).toEqual([]); // baseline seeded, no event
    vi.advanceTimersByTime(300);
    expect(changes).toEqual([]); // still focused: no event
    poller.stop();
  });

  it("reports a loss and a later return, exactly once each", () => {
    const changes: boolean[] = [];
    const p = scriptedProbe(true);
    const poller = startFocusPoller({
      probe: p.probe,
      onChange: (f) => changes.push(f),
      intervalMs: 100,
    });
    vi.advanceTimersByTime(100); // baseline: focused
    p.set(false);
    vi.advanceTimersByTime(100);
    vi.advanceTimersByTime(100); // still unfocused: no second event
    expect(changes).toEqual([false]);
    p.set(true);
    vi.advanceTimersByTime(100);
    expect(changes).toEqual([false, true]);
    poller.stop();
  });

  it("null (no opinion) never fires and never advances the baseline", () => {
    const changes: boolean[] = [];
    const p = scriptedProbe(null);
    const poller = startFocusPoller({
      probe: p.probe,
      onChange: (f) => changes.push(f),
      intervalMs: 100,
    });
    vi.advanceTimersByTime(300); // all null: baseline never seeds
    expect(changes).toEqual([]);
    p.set(false);
    vi.advanceTimersByTime(100); // first real answer: seeds only
    expect(changes).toEqual([]);
    p.set(null);
    vi.advanceTimersByTime(100);
    p.set(false);
    vi.advanceTimersByTime(100); // unchanged: no event
    expect(changes).toEqual([]);
    p.set(true);
    vi.advanceTimersByTime(100);
    expect(changes).toEqual([true]);
    poller.stop();
  });

  it("a throwing probe is skipped, not fatal", () => {
    const changes: boolean[] = [];
    const p = scriptedProbe(true, 2); // first two calls throw
    const poller = startFocusPoller({
      probe: p.probe,
      onChange: (f) => changes.push(f),
      intervalMs: 100,
    });
    vi.advanceTimersByTime(100); // throws: no baseline
    vi.advanceTimersByTime(100); // throws: no baseline
    vi.advanceTimersByTime(100); // true: seeds
    p.set(false);
    vi.advanceTimersByTime(100);
    expect(changes).toEqual([false]);
    poller.stop();
  });

  it("stop() halts polling and isRunning reflects the lifecycle", () => {
    const p = scriptedProbe(true);
    const poller = startFocusPoller({ probe: p.probe, onChange: () => {}, intervalMs: 100 });
    expect(poller.isRunning()).toBe(true);
    vi.advanceTimersByTime(250);
    expect(p.calls()).toBe(2); // t=100 and t=200
    poller.stop();
    expect(poller.isRunning()).toBe(false);
    vi.advanceTimersByTime(500);
    expect(p.calls()).toBe(2); // silence after stop
    poller.stop(); // double stop: no-op
    expect(poller.isRunning()).toBe(false);
  });

  it("polls on the default interval when none is given", () => {
    const p = scriptedProbe(true);
    const poller = startFocusPoller({ probe: p.probe, onChange: () => {} });
    vi.advanceTimersByTime(FOREGROUND_POLL_INTERVAL_MS - 1);
    expect(p.calls()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(p.calls()).toBe(1);
    poller.stop();
  });
});
