// Weapons checklist view (SPEC M4.3): ~580 rows, virtualized list.

import { useMemo, useState } from "react";
import type { ChecklistEntry } from "../../shared/api";
import ChecklistRow from "../app/ChecklistRow";
import ChecklistToolbar from "../app/ChecklistToolbar";
import ItemDetail from "../app/ItemDetail";
import VirtualList from "../app/VirtualList";
import { applyFilters, type StageFilter } from "../app/checklistFilters";
import { useCompletion } from "../app/useCompletion";

const WEAPON_CATEGORIES = new Set(["primary", "secondary", "melee"]);

export default function WeaponsView(): React.ReactElement {
  const { loading, summary, entries, togglePin, toggleExclude } = useCompletion();
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<StageFilter>("all");
  const [selected, setSelected] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      applyFilters(
        entries.filter((e) => WEAPON_CATEGORIES.has(e.category)),
        query,
        stage,
      ),
    [entries, query, stage],
  );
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
      />
      {loading && !summary ? (
        <p className="mt-4 text-sm text-muted">Loading checklist…</p>
      ) : rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No matches.</p>
      ) : (
        <VirtualList
          items={rows}
          height={560}
          rowHeight={36}
          overscan={4}
          testId="weapons-list"
          renderItem={(e) => (
            <div key={e.uniqueName} style={{ height: 36 }}>
              <ChecklistRow
                entry={e}
                testPrefix="weapons"
                selected={e.uniqueName === selected}
                onSelect={() => setSelected(e.uniqueName)}
                onPin={() => void togglePin(e.uniqueName)}
              />
            </div>
          )}
        />
      )}
      {selectedEntry && (
        <div className="mt-4">
          <ItemDetail
            entry={selectedEntry}
            onClose={() => setSelected(null)}
            onPin={() => void togglePin(selectedEntry.uniqueName)}
            onExclude={() => void toggleExclude(selectedEntry.uniqueName)}
          />
        </div>
      )}
    </section>
  );
}
