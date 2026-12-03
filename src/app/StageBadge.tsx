// Stage ladder badge + part progress text (SPEC §1 visual language).

import type { ChecklistEntry, Stage } from "../../shared/api";
import { ownedPartCount } from "./checklistFilters";

const STAGE_LABEL: Record<Stage, string> = {
  missing: "Missing",
  partial: "Parts",
  built: "Unmastered",
  mastered: "Mastered",
};

const STAGE_CLASS: Record<Stage, string> = {
  missing: "border-bg-raised text-muted",
  partial: "border-bg-raised text-primary",
  built: "border-accent text-primary",
  mastered: "border-accent text-accent",
};

export function StageBadge({ stage }: { stage: Stage }): React.ReactElement {
  return (
    <span
      className={`rounded border px-1.5 py-0.5 text-xs ${STAGE_CLASS[stage]}`}
      data-stage={stage}
    >
      {STAGE_LABEL[stage]}
    </span>
  );
}

/** "2/3 parts" for multi-part items; null when the item is a single blueprint. */
export function PartsText(e: ChecklistEntry): string | null {
  if (e.parts.length === 0) return null;
  return `${ownedPartCount(e)}/${e.parts.length} parts`;
}
