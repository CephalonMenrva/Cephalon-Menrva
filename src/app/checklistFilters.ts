// Pure checklist filtering helpers (SPEC M4.2/M4.3 search + stage filters).

import type { ChecklistEntry, ChecklistPart, Stage } from "../../shared/api";

export type StageFilter = Stage | "all";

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
