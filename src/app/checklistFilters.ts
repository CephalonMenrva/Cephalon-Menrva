// Pure checklist filtering + progress helpers (SPEC M4.2/M4.3 search + stage
// filters; dashboard bars + pinned progress for the M6 "in progress" widget).

import type { ChecklistEntry, ChecklistPart, CompletionSummary, Stage } from "../../shared/api";

export type StageFilter = Stage | "all";

/** P2: prime/non-prime split — collection decisions differ between the two. */
export type PrimeFilter = "all" | "prime" | "non-prime";

export const PRIME_FILTER_OPTIONS: PrimeFilter[] = ["all", "prime", "non-prime"];

export const PRIME_FILTER_LABELS: Record<PrimeFilter, string> = {
  all: "All",
  prime: "Prime",
  "non-prime": "Non-prime",
};

/** Arsenal-style weapon categories, in sidebar nav order. Shared by the
 *  Weapons view, the dashboard bars and the sidebar category list. */
export const WEAPON_CATEGORY_ORDER = [
  { key: "primary", label: "Primary" },
  { key: "secondary", label: "Secondary" },
  { key: "melee", label: "Melee" },
  { key: "archwing", label: "Archwing" },
  { key: "companion", label: "Companion" },
  { key: "modular", label: "Modular" },
  { key: "railjack", label: "RailJack" },
] as const;

/** Categories counted as weapons — shared by the Weapons view and the dashboard. */
export const WEAPON_CATEGORIES: ReadonlySet<string> = new Set(
  WEAPON_CATEGORY_ORDER.map((c) => c.key),
);

/** Live chip counts for the toolbar (UI plan §3.4: WFHelper-style pills). */
export function stageCounts(entries: ChecklistEntry[]): Record<StageFilter, number> {
  const counts: Record<StageFilter, number> = {
    all: entries.length,
    missing: 0,
    partial: 0,
    built: 0,
    mastered: 0,
  };
  for (const e of entries) counts[e.stage]++;
  return counts;
}

/** Prime breakdown for the toolbar chips; same convention as stageCounts —
 *  counted over the category-filtered entries, ignoring the other filters. */
export function primeCounts(entries: ChecklistEntry[]): Record<PrimeFilter, number> {
  let prime = 0;
  for (const e of entries) if (e.isPrime) prime++;
  return { all: entries.length, prime, "non-prime": entries.length - prime };
}

export function applyFilters(
  entries: ChecklistEntry[],
  query: string,
  stage: StageFilter,
  prime: PrimeFilter = "all",
): ChecklistEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter((e) => {
    if (stage !== "all" && e.stage !== stage) return false;
    if (prime === "prime" && !e.isPrime) return false;
    if (prime === "non-prime" && e.isPrime) return false;
    return q === "" || e.name.toLowerCase().includes(q);
  });
}

export function ownedPartCount(e: ChecklistEntry): number {
  return e.parts.filter((p) => p.owned).length;
}

export function missingParts(e: ChecklistEntry): ChecklistPart[] {
  return e.parts.filter((p) => !p.owned);
}

export interface GroupStats {
  total: number;
  mastered: number;
  percent: number; // mastered/total, 0..100 rounded to 1 decimal
}

/** Roll the summary's per-category rows up into one bar (warframes/weapons). */
export function groupStats(
  byCategory: CompletionSummary["byCategory"],
  match: (category: string) => boolean,
): GroupStats {
  let total = 0;
  let mastered = 0;
  for (const c of byCategory) {
    if (!match(c.category)) continue;
    total += c.total;
    mastered += c.counts.mastered;
  }
  return {
    total,
    mastered,
    percent: total === 0 ? 0 : Math.round((mastered / total) * 1000) / 10,
  };
}
