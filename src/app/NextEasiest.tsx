// "Next easiest targets" dashboard grid (featuresToAdd.md, dashboard half):
// the engine's easiest-ranked unmastered entries as compact rows — item art
// and name on the left, the parts still needed beside them as an icon chip
// grid. Blueprint chips carry no count (every part is exactly one);
// ingredient chips show the quantity left to get (needed − have) on a badge.
// Clicking a row opens the item detail popup, the same one the pinned cards
// use. The build price is deliberately not shown (2026-12-18 review): the
// grid is about what is missing, not what it costs.

import type { ChecklistEntry } from "../../shared/api";
import { missingParts } from "./checklistFilters";
import TileIcon from "./IconTile";

interface NextEasiestProps {
  /** Easiest-ranked entries, already sliced to what the dashboard shows. */
  entries: ChecklistEntry[];
  /** Row click -> open the item detail popup for this uniqueName. */
  onSelect(uniqueName: string): void;
}

export default function NextEasiest({ entries, onSelect }: NextEasiestProps): React.ReactElement {
  return (
    <div className="mt-4 rounded-lg border border-bg-raised bg-bg-surface p-4">
      <h2 className="font-display text-sm tracking-wide text-accent">Next easiest targets</h2>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Everything is mastered.</p>
      ) : (
        <ul
          className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
          data-testid="next-easiest-grid"
        >
          {entries.map((e) => {
            const parts = missingParts(e);
            // Ingredient chips exclude the recipe rows that carry no extra
            // information: the item itself (the DB lists every entry as its
            // own ×1 assembly ingredient — a blueprint stand-in — and a row
            // is by definition the target being chased, so it can never be
            // "in stock") and parts already shown as blueprint chips above.
            const partKeys = new Set(e.parts.map((p) => p.uniqueName));
            const shorts = e.craftRequires.filter(
              (r) =>
                r.have < r.needed && r.uniqueName !== e.uniqueName && !partKeys.has(r.uniqueName),
            );
            return (
              <li
                key={e.uniqueName}
                className="rounded-lg border border-bg-raised bg-bg-deep p-3"
                data-testid={`target-${e.uniqueName}`}
              >
                <button
                  type="button"
                  data-testid={`target-open-${e.uniqueName}`}
                  title={`Open ${e.name}`}
                  onClick={() => onSelect(e.uniqueName)}
                  className="flex w-full items-center gap-2 text-left"
                >
                  <TileIcon
                    icon={e.icon}
                    name={e.name}
                    letterTestId={`target-tile-${e.uniqueName}`}
                  />
                  <span className="min-w-0 truncate font-display text-sm text-primary">
                    {e.name}
                  </span>
                </button>
                {parts.length > 0 || shorts.length > 0 ? (
                  <ul
                    className="mt-2 flex flex-wrap gap-2"
                    data-testid={`target-needs-${e.uniqueName}`}
                  >
                    {parts.map((p) => (
                      <li key={p.uniqueName} title={`${p.name} — blueprint not owned`}>
                        <TileIcon icon={p.icon} name={p.name} />
                      </li>
                    ))}
                    {shorts.map((r) => (
                      <li
                        key={r.uniqueName}
                        className="relative"
                        title={`${r.name} — ${r.have} of ${r.needed} owned`}
                      >
                        <TileIcon icon={r.icon} name={r.name} />
                        <span
                          className="absolute -right-1.5 -top-1 rounded-full bg-warning px-1 text-[10px] font-bold text-bg-deep"
                          data-testid={`target-short-${e.uniqueName}-${r.uniqueName}`}
                        >
                          ×{r.needed - r.have}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-muted">
                    {e.parts.length === 0 && e.craftRequires.length === 0
                      ? "Nothing tracked — trade or buy."
                      : "Ready to build — everything is in stock."}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
