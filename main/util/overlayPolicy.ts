// Overlay list policy (2026-12-20 overlay fixes): which relics the picker
// overlay lists. Pure — 100% coverage mandate; wired into the settings
// service like the refresh policy.

import type { RelicOverlayFilter } from "../../shared/api";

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
