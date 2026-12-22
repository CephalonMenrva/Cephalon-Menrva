// Relic-picker detection in EE.log (SPEC M6.3a). WFHelper-proven line
// patterns + the guard logic that keeps the open/close state machine from
// double-firing (the game repeats these lines; InitMapping also fires when
// *entering* the picker). Pure — 100% coverage; wired to the tail poll in
// eeLog.ts.

/** One of these fires as the picker's reward grid finishes (re)loading. */
export const PICKER_OPEN_PATTERN =
  /\b(?:ThemedProjectionManager|Projection[A-Za-z_]*)\.lua:\s*(?:LoadingCompleteEnd|PopulateInventoryGrid)\b/i;

/** Input-map rebind: fires entering AND leaving full-screen UI (hence guards). */
export const PICKER_CLOSE_PATTERN = /\bInitMapping for all devices with bindings\b/i;

/**
 * 2026-12-21: game-window focus flips (Sys thread): "WM_ACTIVATEAPP 1" when
 * Warframe takes focus, "0" when it loses it (alt-tab, minimize). Live
 * forensics: the overlay floated over the desktop through an 83 s alt-tab
 * because nothing watched this line.
 */
export const GAME_FOCUS_PATTERN = /\bWM_ACTIVATEAPP\s+([01])\b/;

/** Mission context line; void-fissure tags tell us the relic tier in play. */
export const MISSION_TAG_PATTERN = /(?:^|["\s])activeMissionTag["\s]*[=:]\s*"?([A-Za-z0-9_]+)/;

/** EE.log void tags -> our relic tier names (relicData TIER_ORDER). VOIDT6
 *  ("Omnia") accepts relics of any tier, so it maps to its own marker. */
export const OMNIA_TIER = "Omnia";
export const VOID_TAG_ERAS: Readonly<Record<string, string>> = Object.freeze({
  VOIDT1: "Lith",
  VOIDT2: "Meso",
  VOIDT3: "Neo",
  VOIDT4: "Axi",
  VOIDT5: "Requiem",
  VOIDT6: OMNIA_TIER,
});

/** The grid lines repeat for each projection lua variant: one event/window. */
export const PICKER_OPEN_COOLDOWN_MS = 3_000;

/** InitMapping firing this soon after an open is the entry echo, not a close. */
export const PICKER_ENTRY_WINDOW_MS = 800;

export function isRelicPickerOpenLine(line: string): boolean {
  return PICKER_OPEN_PATTERN.test(line);
}

export function isRelicPickerCloseLine(line: string): boolean {
  return PICKER_CLOSE_PATTERN.test(line);
}

/** Era for a mission-tag line, or null (also null when not a tag line). */
export function parseMissionTier(line: string): string | null {
  if (!line.includes("activeMissionTag")) return null;
  const m = MISSION_TAG_PATTERN.exec(line);
  if (!m) return null;
  return VOID_TAG_ERAS[m[1].toUpperCase()] ?? null;
}

/** A non-void mission tag (EndOfMission, hub...) ends the current tier. */
export function isMissionTagLine(line: string): boolean {
  return MISSION_TAG_PATTERN.test(line);
}

/**
 * Game-window focus from a WM_ACTIVATEAPP line: true = Warframe has focus,
 * false = it lost it (alt-tab, minimize, shutdown). null = not a focus line.
 */
export function parseGameFocus(line: string): boolean | null {
  if (!line.includes("WM_ACTIVATEAPP")) return null;
  const m = GAME_FOCUS_PATTERN.exec(line);
  return m === null ? null : m[1] === "1";
}

export interface PickerSessionState {
  /** Picker screen currently believed open (gates close events). */
  open: boolean;
  /** Stamp of the open that started the current session; -∞ = none. */
  openedAt: number;
  /** Last open-pattern line (even inside cooldown — close guard keys on it). */
  lastOpenLineAt: number;
  /** Last dispatched open event stamp (negative = never). */
  lastOpenAt: number;
  /** Tier of the active void mission, or null outside one. */
  missionTier: string | null;
}

export function freshPickerSession(): PickerSessionState {
  return {
    open: false,
    openedAt: Number.NEGATIVE_INFINITY,
    lastOpenLineAt: Number.NEGATIVE_INFINITY,
    lastOpenAt: -PICKER_OPEN_COOLDOWN_MS,
    missionTier: null,
  };
}

export interface PickerEvents {
  onOpen: (tier: string | null) => void;
  onClose: () => void;
}

/** Feed one EE.log line through the session; dispatches debounced events. */
export function handlePickerLine(
  state: PickerSessionState,
  line: string,
  now: number,
  events: PickerEvents,
): void {
  if (isMissionTagLine(line)) {
    state.missionTier = parseMissionTier(line);
    return;
  }
  if (isRelicPickerOpenLine(line)) {
    // Stamp on every line, even inside the cooldown: a fresh open-line burst
    // keeps the session "recently opened" so entry-echo InitMapping is eaten.
    state.lastOpenLineAt = now;
    if (now - state.lastOpenAt < PICKER_OPEN_COOLDOWN_MS) return;
    state.open = true;
    state.openedAt = now;
    state.lastOpenAt = now;
    events.onOpen(state.missionTier);
    return;
  }
  if (isRelicPickerCloseLine(line)) {
    if (!state.open) return; // not in a picker session (menu churn, login...)
    // InitMapping right after opening = the entry echo, ignore it. Repeated
    // InitMapping lines after that are no-ops: the session is already closed.
    if (now - state.lastOpenLineAt < PICKER_ENTRY_WINDOW_MS) return;
    state.open = false;
    events.onClose();
  }
}
