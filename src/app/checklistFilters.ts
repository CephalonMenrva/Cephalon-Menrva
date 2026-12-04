// Pure checklist filtering + progress helpers (SPEC M4.2/M4.3 search + stage
// filters; dashboard bars + pinned progress for the M6 "in progress" widget).

import type { ChecklistEntry, ChecklistPart, CompletionSummary, Stage } from "../../shared/api";

export type StageFilter = Stage | "all";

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

export function applyFilters(
  entries: ChecklistEntry[],
  query: string,
  stage: StageFilter,
): ChecklistEntry[] {
  const q = query.trim().toLowerCase();
  return entries.filter(
    (e) => (stage === "all" || e.stage === stage) && (q === "" || e.name.toLowerCase().includes(q)),
  );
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

/** How far along one item is: bar percent (0..100) + short human label. */
export function entryProgress(e: ChecklistEntry): { percent: number; label: string } {
  switch (e.stage) {
    case "mastered":
      return { percent: 100, label: `Mastered · Lv ${e.level}` };
    case "built":
      return { percent: Math.round((e.level / 30) * 100), label: `Lv ${e.level}/30` };
    case "partial": {
      const owned = ownedPartCount(e);
      const percent = e.parts.length === 0 ? 0 : Math.round((owned / e.parts.length) * 100);
      return { percent, label: `${owned}/${e.parts.length} parts` };
    }
    default:
      return { percent: 0, label: "Not started" };
  }
}
