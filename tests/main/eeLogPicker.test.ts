import { describe, expect, it } from "vitest";
import {
  OMNIA_TIER,
  PICKER_ENTRY_WINDOW_MS,
  PICKER_OPEN_COOLDOWN_MS,
  freshPickerSession,
  handlePickerLine,
  isMissionTagLine,
  isRelicPickerCloseLine,
  isRelicPickerOpenLine,
  parseGameFocus,
  parseMissionTier,
} from "../../main/inventory/eeLogPicker";

const OPEN = "Lua: .../ThemedProjectionManager.lua: LoadingCompleteEnd";
const OPEN_GRID = "ProjectionManager.lua: PopulateInventoryGrid";
const CLOSE = "InitMapping for all devices with bindings";
const TAG = 'missionInfo: activeMissionTag = "VOIDT4"';
const TAG_END = "missionInfo: activeMissionTag=EndOfMission";
const NOISE = "Sys [Info]: loading bundle /Lotus/Stuff";

function harness() {
  const s = freshPickerSession();
  const opens: Array<string | null> = [];
  let closes = 0;
  const feed = (line: string, now: number) =>
    handlePickerLine(s, line, now, {
      onOpen: (t) => opens.push(t),
      onClose: () => closes++,
    });
  return { s, opens, feed, closed: () => closes };
}

describe("EE.log picker line patterns (M6.3a)", () => {
  it("recognizes open/close/tag lines and nothing else", () => {
    expect(isRelicPickerOpenLine(OPEN)).toBe(true);
    expect(isRelicPickerOpenLine(OPEN_GRID)).toBe(true);
    expect(isRelicPickerOpenLine("ProjectionBounty.lua: LoadingCompleteEnd")).toBe(true);
    expect(isRelicPickerOpenLine(CLOSE)).toBe(false);
    expect(isRelicPickerOpenLine(NOISE)).toBe(false);
    expect(isRelicPickerCloseLine(CLOSE)).toBe(true);
    expect(isRelicPickerCloseLine(OPEN)).toBe(false);
    expect(isMissionTagLine(TAG)).toBe(true);
    expect(isMissionTagLine(NOISE)).toBe(false);
  });

  it("maps void tags to tier names; omnia and unknown tags too", () => {
    expect(parseMissionTier(TAG)).toBe("Axi");
    expect(parseMissionTier("activeMissionTag:VOIDT1")).toBe("Lith");
    expect(parseMissionTier(TAG_END)).toBeNull(); // non-void tag
    expect(parseMissionTier('activeMissionTag = "VOIDT6"')).toBe(OMNIA_TIER);
    expect(parseMissionTier('activeMissionTag = "CAVE_MISSION"')).toBeNull();
    expect(parseMissionTier("activeMissionTaggar nonsense")).toBeNull(); // substring but no match
    expect(parseMissionTier(NOISE)).toBeNull();
  });
});

describe("picker session state machine (M6.3a)", () => {
  it("open -> close happy path carries the mission tier", () => {
    const h = harness();
    h.feed(TAG, 1_000);
    h.feed(OPEN, 2_000);
    expect(h.opens).toEqual(["Axi"]);
    expect(h.s.open).toBe(true);
    h.feed(CLOSE, 2_000 + PICKER_ENTRY_WINDOW_MS + 1);
    expect(h.closed()).toBe(1);
    expect(h.s.open).toBe(false);
  });

  it("open burst inside the cooldown fires one event but refreshes the echo guard", () => {
    const h = harness();
    h.feed(OPEN, 1_000); // event
    h.feed(OPEN_GRID, 2_000); // same screen, other lua -> no second event
    expect(h.opens).toHaveLength(1);
    // InitMapping 500 ms after the *second* line is still the entry echo
    h.feed(CLOSE, 2_000 + PICKER_ENTRY_WINDOW_MS - 1);
    expect(h.closed()).toBe(0);
    // after the entry window it closes
    h.feed(CLOSE, 2_000 + PICKER_ENTRY_WINDOW_MS + 1);
    expect(h.closed()).toBe(1);
  });

  it("no mission tag -> open fires with null tier", () => {
    const h = harness();
    h.feed(OPEN, 1_000);
    expect(h.opens).toEqual([null]);
  });

  it("leaving the void (non-void tag) clears the tier", () => {
    const h = harness();
    h.feed(TAG, 1_000);
    h.feed(TAG_END, 2_000);
    h.feed(OPEN, 3_000);
    expect(h.opens).toEqual([null]); // orbiter picker: no tier
  });

  it("close without a session, repeated closes and noise are ignored", () => {
    const h = harness();
    h.feed(CLOSE, 1_000); // never opened
    h.feed(NOISE, 1_100); // plain lines pass through untouched
    expect(h.closed()).toBe(0);
    h.feed(OPEN, 2_000);
    const t = 2_000 + PICKER_ENTRY_WINDOW_MS + 1;
    h.feed(CLOSE, t);
    h.feed(CLOSE, t + 1); // duplicate InitMapping burst: session already closed
    expect(h.closed()).toBe(1);
    h.feed(NOISE, t + 500);
    expect(h.closed()).toBe(1);
  });

  it("second picker session after the open cooldown fires again", () => {
    const h = harness();
    h.feed(OPEN, 1_000);
    h.feed(CLOSE, 1_500);
    h.feed(OPEN, 1_000 + PICKER_OPEN_COOLDOWN_MS);
    expect(h.opens).toHaveLength(2);
  });
});

describe("game focus lines (WM_ACTIVATEAPP, 2026-12-21)", () => {
  it("reads the focus flag from real EE.log lines", () => {
    expect(parseGameFocus("7.012 Sys [Info]: WM_ACTIVATEAPP 1")).toBe(true);
    expect(parseGameFocus("43.570 Sys [Info]: WM_ACTIVATEAPP 0")).toBe(false);
  });

  it("everything else is not a focus line", () => {
    expect(parseGameFocus(NOISE)).toBeNull();
    expect(parseGameFocus("Sys [Info]: WM_ACTIVATEAPPX 1")).toBeNull();
    expect(parseGameFocus("Sys [Info]: WM_ACTIVATEAPP 2")).toBeNull();
    expect(parseGameFocus(TAG)).toBeNull();
  });
});
