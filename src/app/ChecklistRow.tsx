// One checklist row (used by Warframes + Weapons views, SPEC M4.2/M4.3).

import type { ChecklistEntry } from "../../shared/api";
import { PartsText, StageBadge } from "./StageBadge";

interface ChecklistRowProps {
  entry: ChecklistEntry;
  testPrefix: string;
  selected: boolean;
  onSelect(): void;
  onPin(): void;
}

export default function ChecklistRow({
  entry,
  testPrefix,
  selected,
  onSelect,
  onPin,
}: ChecklistRowProps): React.ReactElement {
  const parts = PartsText(entry);
  return (
    <li
      data-testid={`${testPrefix}-${entry.uniqueName}`}
      className={`flex items-center gap-2 border-b border-bg-raised px-2 py-1.5 text-sm ${
        selected ? "bg-bg-raised" : "hover:bg-bg-surface"
      }`}
    >
      <button
        type="button"
        data-testid={`select-${entry.uniqueName}`}
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <span className="truncate text-primary">{entry.name}</span>
        <StageBadge stage={entry.stage} />
        {parts && <span className="text-xs text-muted">{parts}</span>}
        {entry.level > 0 && entry.stage !== "mastered" && (
          <span className="text-xs text-muted">lvl {entry.level}</span>
        )}
      </button>
      {entry.pinned && (
        <span className="text-accent" title="Pinned target" aria-hidden>
          ★
        </span>
      )}
      <button
        type="button"
        data-testid={`pin-${entry.uniqueName}`}
        onClick={onPin}
        className="rounded border border-bg-raised px-1.5 py-0.5 text-xs text-muted hover:text-accent"
      >
        {entry.pinned ? "unpin" : "pin"}
      </button>
    </li>
  );
}
