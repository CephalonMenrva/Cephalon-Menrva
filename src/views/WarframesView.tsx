// Warframes checklist view (SPEC M4.2): stage badges, part progress,
// search + stage filters, detail/Farm board on select.

import { useMemo, useState } from "react";
import type { ChecklistEntry } from "../../shared/api";
import ChecklistRow from "../app/ChecklistRow";
import ChecklistToolbar from "../app/ChecklistToolbar";
import ItemDetail from "../app/ItemDetail";
import { applyFilters, type StageFilter } from "../app/checklistFilters";
import { useCompletion } from "../app/useCompletion";

export default function WarframesView(): React.ReactElement {
  const { loading, summary, entries, togglePin, toggleExclude } = useCompletion();
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<StageFilter>("all");
  const [selected, setSelected] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      applyFilters(
        entries.filter((e) => e.category === "warframe"),
        query,
        stage,
      ),
    [entries, query, stage],
  );
  const selectedEntry: ChecklistEntry | undefined = entries.find((e) => e.uniqueName === selected);

  return (
    <section>
      <h1 className="font-display text-2xl text-primary">Warframes</h1>
      {summary && (
        <p className="mt-1 text-sm text-muted" data-testid="warframes-percent">
          {summary.hasInventory
            ? `${summary.counts.mastered}/${summary.total} mastered`
            : "No inventory loaded — import one in Settings to track progress."}
        </p>
      )}
      <ChecklistToolbar
        testPrefix="warframes"
        query={query}
        stage={stage}
        onQuery={setQuery}
        onStage={setStage}
      />
      {loading && !summary ? (
        <p className="mt-4 text-sm text-muted">Loading checklist…</p>
      ) : (
        <ul className="mt-3">
          {rows.map((e) => (
            <ChecklistRow
              key={e.uniqueName}
              entry={e}
              testPrefix="warframes"
              selected={e.uniqueName === selected}
              onSelect={() => setSelected(e.uniqueName)}
              onPin={() => void togglePin(e.uniqueName)}
            />
          ))}
          {rows.length === 0 && <li className="py-2 text-sm text-muted">No matches.</li>}
        </ul>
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
