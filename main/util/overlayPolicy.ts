// Overlay list policy (2026-12-20 overlay fixes): which relics the picker
// overlay lists. Pure — 100% coverage mandate; wired into the settings
// service like the refresh policy.

import type { OverlayEra, RelicOverlayFilter } from "../../shared/api";

export const OVERLAY_FILTER_CHOICES = ["all", "pinned", "pinned-first"] as const;

const VALID = new Set<string>(OVERLAY_FILTER_CHOICES);

export const DEFAULT_OVERLAY_FILTER: RelicOverlayFilter = "all";

/**
 * Coerce untrusted stored input (JSON on disk) to a valid filter value.
 * Anything invalid falls back to the default ("all") — same contract as
 * sanitizeRefreshMinutes.
 */
export function sanitizeOverlayFilter(input: unknown): RelicOverlayFilter {
  return typeof input === "string" && VALID.has(input)
    ? (input as RelicOverlayFilter)
    : DEFAULT_OVERLAY_FILTER;
}

/** Manual era lock choices shown as chips on the overlay (2026-12-21). */
export const OVERLAY_ERAS: readonly OverlayEra[] = Object.freeze([
  "auto",
  "Lith",
  "Meso",
  "Neo",
  "Axi",
  "Requiem",
  "Omnia",
] as const);

const VALID_ERAS = new Set<string>(OVERLAY_ERAS);

export const DEFAULT_OVERLAY_ERA: OverlayEra = "auto";

/** Same whitelist contract as sanitizeOverlayFilter, for the era lock. */
export function sanitizeOverlayEra(input: unknown): OverlayEra {
  return typeof input === "string" && VALID_ERAS.has(input)
    ? (input as OverlayEra)
    : DEFAULT_OVERLAY_ERA;
}
