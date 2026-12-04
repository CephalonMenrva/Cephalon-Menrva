// Weapons checklist view (SPEC M4.3; grid redesign M6.5c): ~580 items in a
// windowed tile grid, detail/Farm board in a right rail on wide layouts.

import { useMemo, useState } from "react";
import type { ChecklistEntry } from "../../shared/api";
import ItemCard from "../app/ItemCard";
import ChecklistToolbar from "../app/ChecklistToolbar";
import ItemDetail from "../app/ItemDetail";
import VirtualGrid from "../app/VirtualGrid";
import { applyFilters, stageCounts, type StageFilter } from "../app/checklistFilters";
import { useCompletion } from "../app/useCompletion";

const WEAPON_CATEGORIES = new Set(["primary", "secondary", "melee"]);

export default function WeaponsView(): React.ReactElement {
  const { loading, summary, entries, togglePin, toggleExclude } = useCompletion();
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<StageFilter>("all");
  const [selected, setSelected] = useState<string | null>(null);

  const byCategory = useMemo(
    () => entries.filter((e) => WEAPON_CATEGORIES.has(e.category)),
    [entries],
  );
  const rows = useMemo(() => applyFilters(byCategory, query, stage), [byCategory, query, stage]);
  const counts = useMemo(() => stageCounts(byCategory), [byCategory]);
  const selectedEntry: ChecklistEntry | undefined = entries.find((e) => e.uniqueName === selected);

  return (
    <section>
      <h1 className="font-display text-2xl text-primary">Weapons</h1>
      {summary && (
        <p className="mt-1 text-sm text-muted" data-testid="weapons-percent">
          {summary.hasInventory
            ? `${summary.counts.mastered}/${summary.total} mastered overall`
            : "No inventory loaded — import one in Settings to track progress."}
        </p>
      )}
      <ChecklistToolbar
        testPrefix="weapons"
        query={query}
        stage={stage}
        onQuery={setQuery}
        onStage={setStage}
        counts={counts}
      />
      <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-4">
        <div>
          {loading && !summary ? (
            <p className="mt-4 text-sm text-muted">Loading checklist…</p>
          ) : rows.length === 0 ? (
            <p className="mt-1 py-2 text-sm text-muted">No matches.</p>
          ) : (
            <VirtualGrid
              items={rows}
              height={560}
              testId="weapons-grid"
              renderItem={(e) => (
                <ItemCard
                  entry={e}
                  testPrefix="weapons"
                  selected={e.uniqueName === selected}
                  onSelect={() => setSelected(e.uniqueName)}
                  onPin={() => void togglePin(e.uniqueName)}
                />
              )}
            />
          )}
        </div>
        {selectedEntry && (
          <div className="xl:sticky xl:top-0">
            <ItemDetail
              entry={selectedEntry}
              onClose={() => setSelected(null)}
              onPin={() => void togglePin(selectedEntry.uniqueName)}
              onExclude={() => void toggleExclude(selectedEntry.uniqueName)}
            />
          </div>
        )}
      </div>
    </section>
  );
}
