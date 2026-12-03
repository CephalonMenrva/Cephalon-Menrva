// Item detail + Farm board (SPEC M4.4): parts status and, for each unowned
// craft component, the top drop locations from the bundled drop rows.

import { useEffect, useMemo, useState } from "react";
import type { ChecklistEntry, DropRow } from "../../shared/api";
import { missingParts } from "./checklistFilters";
import { StageBadge } from "./StageBadge";

function dropRowLine(r: DropRow): string {
  const bits: string[] = [];
  if (r.relicTier) bits.push(`${r.relicTier}${r.relicName ? ` ${r.relicName}` : ""}`);
  if (r.rotation) bits.push(`rot ${r.rotation}`);
  if (r.chance != null) bits.push(`${r.chance}%`);
  const suffix = bits.length > 0 ? ` (${bits.join(", ")})` : "";
  return `${r.place}${suffix}`;
}

interface ItemDetailProps {
  entry: ChecklistEntry;
  onClose(): void;
  onPin(): void;
  onExclude(): void;
}

export default function ItemDetail({
  entry,
  onClose,
  onPin,
  onExclude,
}: ItemDetailProps): React.ReactElement {
  // Farm targets: the whole item when it can drop/buy as one piece (or is a
  // single blueprint), plus each missing craft part. Mastered -> no queries.
  const targets = useMemo(
    () =>
      entry.stage === "mastered" ? [] : [entry.name, ...missingParts(entry).map((p) => p.name)],
    [entry],
  );
  const [sources, setSources] = useState<Map<string, DropRow[]>>(new Map());

  useEffect(() => {
    const api = window.api;
    if (!api || targets.length === 0) return;
    let live = true;
    void Promise.all(
      targets.map(async (name) => [name, await api.getDropSources(name, 3)] as const),
    ).then((pairs) => {
      if (live) setSources(new Map(pairs));
    });
    return () => {
      live = false;
    };
  }, [targets]);

  return (
    <div
      className="rounded-lg border border-accent bg-bg-surface p-4"
      data-testid={`item-detail-${entry.uniqueName}`}
    >
      <div className="flex items-center gap-2">
        <h2 className="font-display text-lg text-primary">{entry.name}</h2>
        <StageBadge stage={entry.stage} />
        {entry.level > 0 && <span className="text-xs text-muted">level {entry.level}/30</span>}
        {entry.buildPrice != null && (
          <span className="text-xs text-muted">{entry.buildPrice.toLocaleString()} ‡</span>
        )}
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            data-testid={`detail-pin-${entry.uniqueName}`}
            onClick={onPin}
            className={`rounded border px-2 py-1 text-xs ${
              entry.pinned
                ? "border-accent text-accent"
                : "border-bg-raised text-muted hover:text-primary"
            }`}
          >
            {entry.pinned ? "Unpin" : "Pin"}
          </button>
          <button
            type="button"
            data-testid={`detail-exclude-${entry.uniqueName}`}
            onClick={() => {
              onExclude();
              onClose();
            }}
            className="rounded border border-bg-raised px-2 py-1 text-xs text-muted hover:text-primary"
          >
            Exclude
          </button>
          <button
            type="button"
            data-testid={`detail-close-${entry.uniqueName}`}
            onClick={onClose}
            className="rounded border border-bg-raised px-2 py-1 text-xs text-muted hover:text-primary"
          >
            Close
          </button>
        </div>
      </div>

      {entry.parts.length > 0 && (
        <ul className="mt-3 space-y-1">
          {entry.parts.map((p) => (
            <li key={p.uniqueName} className="flex items-center gap-2 text-sm">
              <span
                className={p.owned ? "text-accent" : "text-muted"}
                data-testid={`part-${p.uniqueName}`}
              >
                {p.owned ? "✔" : "✘"}
              </span>
              <span className={p.owned ? "text-primary" : "text-muted"}>{p.name}</span>
            </li>
          ))}
        </ul>
      )}

      {targets.map((name) => {
        const rows = sources.get(name);
        return (
          <div key={name} className="mt-3" data-testid={`farm-${name}`}>
            <h3 className="font-display text-xs tracking-wide text-accent">
              Where to farm — {name}
            </h3>
            {rows && rows.length > 0 ? (
              <ol className="mt-1 list-decimal pl-5 text-sm text-muted">
                {rows.map((r, i) => (
                  <li key={`${r.place}-${i}`}>{dropRowLine(r)}</li>
                ))}
              </ol>
            ) : (
              <p className="mt-1 text-sm text-muted">
                No drop data — this item is usually bought or traded.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
