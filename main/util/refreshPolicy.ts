// Refresh policy (SPEC §4): auto-refresh picker is Off/5/10/30/60 min,
// with a hard floor of 5 minutes regardless of what is requested.

export const REFRESH_CHOICES = [5, 10, 30, 60] as const;
export type RefreshChoice = (typeof REFRESH_CHOICES)[number];
export type RefreshMinutes = RefreshChoice | "off";

export const DEFAULT_REFRESH_MINUTES: RefreshChoice = 10;

const VALID = new Set<number>(REFRESH_CHOICES);

/**
 * Coerce untrusted stored input (JSON on disk) to a valid policy value.
 * Anything invalid falls back to the default (10 min) — never "undefined",
 * never below the 5-minute floor.
 */
export function sanitizeRefreshMinutes(input: unknown): RefreshMinutes {
  if (input === "off") return "off";
  if (typeof input === "number" && VALID.has(input)) {
    return input as RefreshChoice;
  }
  return DEFAULT_REFRESH_MINUTES;
}

/** Milliseconds between auto fetches, or null when auto-refresh is off. */
export function refreshIntervalMs(policy: RefreshMinutes): number | null {
  if (policy === "off") return null;
  return policy * 60_000;
}
