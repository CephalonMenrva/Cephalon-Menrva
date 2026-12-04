// Search + stage-filter toolbar shared by the checklist views (SPEC M4.2).

import type { StageFilter } from "./checklistFilters";

const STAGE_OPTIONS: StageFilter[] = ["all", "missing", "partial", "built", "mastered"];
const STAGE_LABELS: Record<StageFilter, string> = {
  all: "All",
  missing: "Missing",
  partial: "Parts",
  built: "Unmastered",
  mastered: "Mastered",
};

interface ToolbarProps {
  testPrefix: string;
  query: string;
  stage: StageFilter;
  onQuery(next: string): void;
  onStage(next: StageFilter): void;
  /** Live per-stage chip counts over the category-filtered entries (M6.5c). */
  counts?: Record<StageFilter, number>;
}

export default function ChecklistToolbar({
  testPrefix,
  query,
  stage,
  onQuery,
  onStage,
  counts,
}: ToolbarProps): React.ReactElement {
  return (
    <div className="mt-3 flex shrink-0 flex-wrap items-center gap-2">
      <input
        type="search"
        data-testid={`${testPrefix}-search`}
        placeholder="Search…"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        className="rounded-lg border border-bg-raised bg-bg-surface px-3 py-1.5 text-sm text-primary placeholder:text-muted focus:border-accent"
      />
      <div role="radiogroup" aria-label="Stage filter" className="flex gap-1">
        {STAGE_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            role="radio"
            aria-checked={stage === opt}
            data-testid={`${testPrefix}-stage-${opt}`}
            onClick={() => onStage(opt)}
            className={`rounded border px-2 py-1 text-xs ${
              stage === opt
                ? "border-accent text-accent"
                : "border-bg-raised text-muted hover:text-primary"
            }`}
          >
            {STAGE_LABELS[opt]}
            {counts && (
              <span data-testid={`${testPrefix}-count-${opt}`} className="ml-1 opacity-70">
                {counts[opt]}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export { STAGE_OPTIONS, STAGE_LABELS };
