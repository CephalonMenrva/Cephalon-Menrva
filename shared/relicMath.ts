// Relic odds math (M6.1d, docs/relicOddsPlan.md): each relic crack rolls
// exactly one reward independently — there is no pity/rotation system, so the
// honest model is the geometric distribution: confidence, not certitude.
// Pure functions over fractions (0..1), never percentages — convert at the
// call site. Renderer-safe: no main-process imports. 100% coverage mandate.

/**
 * Chance of at least one success within `n` independent cracks at per-crack
 * chance `p`: 1 − (1−p)ⁿ. Forward direction ("I own/run n of these").
 */
export function confidenceForRuns(p: number, n: number): number {
  if (n <= 0) return 0;
  if (p >= 1) return 1;
  if (!(p > 0)) return 0; // p <= 0 (or NaN): success never happens
  return 1 - (1 - p) ** n;
}

/**
 * Cracks needed to reach confidence `c` (geometric quantile, rounded up):
 * ⌈ln(1−c) / ln(1−p)⌉. The headline "statistical guarantee" number.
 * Infinity when the target is unreachable (c → 1 with p < 1, or p ≤ 0).
 */
export function runsForConfidence(p: number, c: number): number {
  if (c <= 0) return 0;
  if (c >= 1) return Infinity;
  if (p >= 1) return 1;
  if (!(p > 0)) return Infinity;
  return Math.ceil(Math.log1p(-c) / Math.log1p(-p));
}

/** Average cracks to the first copy: 1/p. Infinity when p <= 0. */
export function expectedRuns(p: number): number {
  if (p >= 1) return 1;
  if (!(p > 0)) return Infinity;
  return 1 / p;
}

/**
 * Raw chance adjusted for tables that don't sum to 100 (upstream data gaps
 * like Meso D1's missing common). DE always rolls something, so the table
 * sum is the honest denominator. Returns 0 for a non-positive sum.
 */
export function normalizeChance(chance: number, tableSum: number): number {
  if (!(tableSum > 0)) return 0;
  return chance / tableSum;
}

/** Confidence ladder the odds panel shows: median, 90, 95, 99%. */
export const CONFIDENCE_LADDER = [0.5, 0.9, 0.95, 0.99] as const;
