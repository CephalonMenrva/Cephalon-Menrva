// Search + stage-filter + prime-filter toolbar shared by the checklist
// views (SPEC M4.2; P2: prime/non-prime chips — collection decisions differ
// between prime and non-prime drops).

import type { PrimeFilter, StageFilter } from "./checklistFilters";
import { PRIME_FILTER_LABELS, PRIME_FILTER_OPTIONS } from "./checklistFilters";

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
  prime: PrimeFilter;
  onQuery(next: string): void;
  onStage(next: StageFilter): void;
  onPrime(next: PrimeFilter): void;
  /** Live per-stage chip counts over the category-filtered entries (M6.5c). */
  counts?: Record<StageFilter, number>;
  /** Live per-prime chip counts over the same entries (P2). */
  primeCounts?: Record<PrimeFilter, number>;
}

export default function ChecklistToolbar({
  testPrefix,
  query,
  stage,
  prime,
  onQuery,
  onStage,
  onPrime,
  counts,
  primeCounts,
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
      <div role="radiogroup" aria-label="Prime filter" className="flex gap-1">
        {PRIME_FILTER_OPTIONS.map((opt) => (
          <button
            key={opt}
            type="button"
            role="radio"
            aria-checked={prime === opt}
            data-testid={`${testPrefix}-prime-${opt}`}
            onClick={() => onPrime(opt)}
            className={`rounded border px-2 py-1 text-xs ${
              prime === opt
                ? "border-accent text-accent"
                : "border-bg-raised text-muted hover:text-primary"
            }`}
          >
            {PRIME_FILTER_LABELS[opt]}
            {primeCounts && (
              <span data-testid={`${testPrefix}-prime-count-${opt}`} className="ml-1 opacity-70">
                {primeCounts[opt]}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export { STAGE_OPTIONS, STAGE_LABELS };
