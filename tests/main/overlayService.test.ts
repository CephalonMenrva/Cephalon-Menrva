import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OVERLAY_AUTO_HIDE_MS,
  OVERLAY_REFOCUS_SETTLE_MS,
  OVERLAY_UNFOCUS_GRACE_MS,
  registerOverlay,
  type OverlayWin,
} from "../../main/overlay/service";
import type { OverlayEvent } from "../../shared/api";

class FakeWin implements OverlayWin {
  shown = 0;
  hidden = 0;
  dead = false;
  events: OverlayEvent[] = [];
  show(): void {
    this.shown++;
  }
  hide(): void {
    this.hidden++;
  }
  destroyed(): boolean {
    return this.dead;
  }
  destroy(): void {
    this.dead = true;
  }
  send(ev: OverlayEvent): void {
    this.events.push(ev);
  }
}

function harness() {
  const made: FakeWin[] = [];
  const access = registerOverlay({
    createWindow: () => {
      const w = new FakeWin();
      made.push(w);
      return w;
    },
  });
  return { access, made, last: () => made[made.length - 1] };
}

function harnessWith(isGameFocusedNow: () => boolean | null) {
  const made: FakeWin[] = [];
  const access = registerOverlay({
    createWindow: () => {
      const w = new FakeWin();
      made.push(w);
      return w;
    },
    isGameFocusedNow,
  });
  return { access, made, last: () => made[made.length - 1] };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("relic overlay service (M6.3b)", () => {
  it("open shows the window with the tier event; auto-hide closes it", () => {
    const h = harness();
    h.access.onOpen("Axi");
    expect(h.made).toHaveLength(1);
    expect(h.last().events).toEqual([{ kind: "open", tier: "Axi" }]);
    expect(h.last().shown).toBe(1);
    vi.advanceTimersByTime(OVERLAY_AUTO_HIDE_MS - 1);
    expect(h.last().hidden).toBe(0);
    vi.advanceTimersByTime(1);
    expect(h.last().hidden).toBe(1); // safety net when the close line is missed
  });

  it("explicit close hides; the auto-hide timer is cancelled", () => {
    const h = harness();
    h.access.onOpen(null);
    h.access.onClose();
    expect(h.last().hidden).toBe(1);
    vi.advanceTimersByTime(OVERLAY_AUTO_HIDE_MS);
    expect(h.last().hidden).toBe(1); // no double hide
  });

  it("the window is reused; destroyed windows are rebuilt", () => {
    const h = harness();
    h.access.onOpen("Lith");
    h.access.onClose();
    h.access.onOpen("Meso"); // same window
    expect(h.made).toHaveLength(1);
    h.last().dead = true;
    h.access.onOpen("Neo"); // rebuilt
    expect(h.made).toHaveLength(2);
    expect(h.last().shown).toBe(1);
  });

  it("toggle off hides a visible window and suppresses future opens", () => {
    const h = harness();
    h.access.onOpen("Axi");
    h.access.setEnabled(false);
    expect(h.last().hidden).toBe(1);
    h.access.onOpen("Axi");
    expect(h.made).toHaveLength(1); // no new window, no re-show
    expect(h.last().shown).toBe(1);
    h.access.setEnabled(true);
    h.access.onOpen("Axi");
    expect(h.last().shown).toBe(2);
  });

  it("prewarm builds the hidden window once; the first open shows it", () => {
    const h = harness();
    h.access.prewarm();
    h.access.prewarm(); // idempotent
    expect(h.made).toHaveLength(1);
    expect(h.last().shown).toBe(0); // stays hidden until a picker opens
    expect(h.last().events).toEqual([]);
    h.access.onOpen("Lith");
    expect(h.made).toHaveLength(1); // reuses the warmed window
    expect(h.last().shown).toBe(1);
    expect(h.last().events).toEqual([{ kind: "open", tier: "Lith" }]);
  });

  it("close/stop with no window (or a destroyed one) are no-ops", () => {
    const h = harness();
    h.access.onClose(); // never opened
    h.access.stop(); // never created
    h.access.onOpen("Axi");
    h.last().dead = true;
    h.access.onClose(); // destroyed: hide skipped
    expect(h.last().hidden).toBe(0);
    h.access.stop(); // already destroyed: destroy skipped, timer cleared
    vi.advanceTimersByTime(OVERLAY_AUTO_HIDE_MS);
    expect(h.last().hidden).toBe(0);
  });

  it("stop destroys a live window and the next open rebuilds it", () => {
    const h = harness();
    h.access.onOpen("Requiem");
    h.access.stop();
    expect(h.last().dead).toBe(true);
    h.access.onOpen("Requiem");
    expect(h.made).toHaveLength(2);
  });
});

describe("focus-aware hide/re-show (WM_ACTIVATEAPP, 2026-12-21)", () => {
  it("hides after the grace period when the game loses focus", () => {
    const h = harness();
    h.access.onOpen("Axi");
    h.access.onGameFocus(false);
    h.access.onGameFocus(false); // duplicate loss line: queued only once
    expect(h.last().hidden).toBe(0); // grace: a quick alt-tab must not blink
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS - 1);
    expect(h.last().hidden).toBe(0);
    vi.advanceTimersByTime(1);
    expect(h.last().hidden).toBe(1);
  });

  it("focus returning within the grace period cancels the hide", () => {
    const h = harness();
    h.access.onOpen("Axi");
    h.access.onGameFocus(false);
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS - 500);
    h.access.onGameFocus(true);
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS + OVERLAY_REFOCUS_SETTLE_MS);
    expect(h.last().hidden).toBe(0); // never hidden
    expect(h.last().shown).toBe(1); // and nothing to re-show
  });

  it("re-shows after the settle delay when focus returns (picker still open)", () => {
    const h = harness();
    h.access.onOpen("Axi");
    h.access.onGameFocus(false);
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS);
    expect(h.last().hidden).toBe(1);
    h.access.onGameFocus(true);
    vi.advanceTimersByTime(1_000);
    h.access.onGameFocus(true); // duplicate gain line: reschedules, no double-show
    vi.advanceTimersByTime(OVERLAY_REFOCUS_SETTLE_MS - 1);
    expect(h.last().shown).toBe(1);
    vi.advanceTimersByTime(1);
    expect(h.last().shown).toBe(2); // panel is back; renderer kept the list
  });

  it("a close line during the settle window cancels the re-show (self-heal)", () => {
    const h = harness();
    h.access.onOpen("Axi");
    h.access.onGameFocus(false);
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS);
    h.access.onGameFocus(true);
    vi.advanceTimersByTime(1_000); // the picker's close line flushes after refocus
    h.access.onClose("log");
    vi.advanceTimersByTime(OVERLAY_REFOCUS_SETTLE_MS + OVERLAY_UNFOCUS_GRACE_MS);
    expect(h.last().shown).toBe(1); // no stale panel flash
    expect(h.last().hidden).toBe(2); // hidden by unfocus + closed by log
  });

  it("tabbing away again during the settle window keeps the overlay hidden", () => {
    const h = harness();
    h.access.onOpen("Axi");
    h.access.onGameFocus(false);
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS);
    h.access.onGameFocus(true); // re-show scheduled...
    vi.advanceTimersByTime(500);
    h.access.onGameFocus(false); // ...but away again before it fires
    vi.advanceTimersByTime(OVERLAY_REFOCUS_SETTLE_MS + OVERLAY_UNFOCUS_GRACE_MS);
    expect(h.last().shown).toBe(1);
    expect(h.last().hidden).toBe(1);
  });

  it("a window destroyed during the settle window skips the re-show", () => {
    const h = harness();
    h.access.onOpen("Axi");
    h.access.onGameFocus(false);
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS);
    h.access.onGameFocus(true);
    h.last().dead = true; // window dies while the settle timer runs
    vi.advanceTimersByTime(OVERLAY_REFOCUS_SETTLE_MS);
    expect(h.last().shown).toBe(1);
  });

  it("focus lines with nothing shown never create a window", () => {
    const h = harness();
    h.access.onGameFocus(false); // never opened
    h.access.onGameFocus(true); // startup WM_ACTIVATEAPP 1: silent no-op
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS + OVERLAY_REFOCUS_SETTLE_MS);
    expect(h.made).toHaveLength(0);
  });

  it("a re-shown overlay restarts the auto-hide safety net", () => {
    const h = harness();
    h.access.onOpen("Axi");
    h.access.onGameFocus(false);
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS);
    h.access.onGameFocus(true);
    vi.advanceTimersByTime(OVERLAY_REFOCUS_SETTLE_MS);
    expect(h.last().shown).toBe(2);
    vi.advanceTimersByTime(OVERLAY_AUTO_HIDE_MS);
    expect(h.last().hidden).toBe(2); // safety net fires again after re-show
  });

  it("stop() while a focus timer is pending leaves nothing behind", () => {
    const h = harness();
    h.access.onOpen("Axi");
    h.access.onGameFocus(false);
    h.access.stop();
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS + OVERLAY_REFOCUS_SETTLE_MS);
    expect(h.last().dead).toBe(true);
    expect(h.last().hidden).toBe(0); // destroyed before the grace hide fired
  });
});

describe("show-time focus check (OS foreground poll, 2026-12-21)", () => {
  it("a picker opened while the game is already unfocused steps aside after the grace", () => {
    const h = harnessWith(() => false);
    h.access.onOpen("Axi");
    expect(h.last().shown).toBe(1);
    expect(h.last().hidden).toBe(0); // grace: not an instant blink
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS);
    expect(h.last().hidden).toBe(1); // the panel never floated over the desktop
    h.access.onGameFocus(true); // user returns to the game
    vi.advanceTimersByTime(OVERLAY_REFOCUS_SETTLE_MS);
    expect(h.last().shown).toBe(2); // ...and comes back if the picker is still open
  });

  it("a picker opened while the game is focused stays put", () => {
    const h = harnessWith(() => true);
    h.access.onOpen("Axi");
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS + OVERLAY_REFOCUS_SETTLE_MS);
    expect(h.last().shown).toBe(1);
    expect(h.last().hidden).toBe(0);
  });

  it("an unknown answer (null) changes nothing", () => {
    const h = harnessWith(() => null);
    h.access.onOpen("Axi");
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS + OVERLAY_REFOCUS_SETTLE_MS);
    expect(h.last().shown).toBe(1);
    expect(h.last().hidden).toBe(0);
  });

  it("a close during the grace window wins over the unfocus hide", () => {
    const h = harnessWith(() => false);
    h.access.onOpen("Axi");
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS - 500);
    h.access.onClose("log"); // the picker closed while unfocused
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS + OVERLAY_REFOCUS_SETTLE_MS);
    expect(h.last().hidden).toBe(1); // hidden once, by the close line
  });
});

describe("hotkey toggle (Ctrl+Shift+Space, 2026-12-22)", () => {
  it("shows the prewarmed panel instantly with the last known tier", () => {
    const h = harness();
    h.access.prewarm();
    h.access.onOpen("Axi");
    h.access.onClose("log"); // picker closed; the next visit's line has not flushed
    h.access.toggleManual();
    expect(h.made).toHaveLength(1); // reuses the prewarmed window
    expect(h.last().shown).toBe(2);
    expect(h.last().events).toEqual([
      { kind: "open", tier: "Axi" },
      { kind: "open", tier: "Axi" },
    ]);
    vi.advanceTimersByTime(OVERLAY_AUTO_HIDE_MS);
    expect(h.last().hidden).toBe(2); // safety net re-arms after a manual show
  });

  it("hides a visible panel; the next press brings it back", () => {
    const h = harness();
    h.access.prewarm();
    h.access.onOpen("Lith");
    h.access.toggleManual();
    expect(h.last().hidden).toBe(1);
    h.access.toggleManual();
    expect(h.last().shown).toBe(2);
    expect(h.last().events.at(-1)).toEqual({ kind: "open", tier: "Lith" });
  });

  it("before any picker open the panel comes up tier-less (era chips)", () => {
    const h = harness();
    h.access.toggleManual(); // no prewarm either: lazily built
    expect(h.made).toHaveLength(1);
    expect(h.last().shown).toBe(1);
    expect(h.last().events).toEqual([{ kind: "open", tier: null }]);
  });

  it("is a no-op while the overlay is disabled in settings", () => {
    const h = harness();
    h.access.setEnabled(false);
    h.access.toggleManual();
    expect(h.made).toHaveLength(0); // no window, no show
    h.access.onOpen("Axi"); // ignored too (pre-existing rule)
    h.access.toggleManual();
    expect(h.made).toHaveLength(0);
  });

  it("supersedes a pending re-show and does not double-show on refocus", () => {
    const h = harness();
    h.access.onOpen("Axi");
    h.access.onGameFocus(false);
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS);
    expect(h.last().hidden).toBe(1);
    h.access.onGameFocus(true); // settle scheduled...
    vi.advanceTimersByTime(1_000);
    h.access.toggleManual(); // ...but the player asks for the panel now
    expect(h.last().shown).toBe(2); // instant: no waiting for the settle
    h.access.onGameFocus(true); // duplicate gain line
    vi.advanceTimersByTime(OVERLAY_REFOCUS_SETTLE_MS + OVERLAY_UNFOCUS_GRACE_MS);
    expect(h.last().shown).toBe(2); // the toggle cleared the pending reaction
    expect(h.last().hidden).toBe(1);
  });

  it("while the game is unfocused steps aside after the grace", () => {
    const h = harnessWith(() => false);
    h.access.toggleManual();
    expect(h.last().shown).toBe(1);
    expect(h.last().hidden).toBe(0); // grace: not an instant blink
    vi.advanceTimersByTime(OVERLAY_UNFOCUS_GRACE_MS);
    expect(h.last().hidden).toBe(1); // never floats over the desktop
  });
});
