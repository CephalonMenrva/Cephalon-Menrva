// Pure checklist filtering helpers (SPEC M4.2/M4.3 search + stage filters).

import type { ChecklistEntry, ChecklistPart, Stage } from "../../shared/api";

export type StageFilter = Stage | "all";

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
