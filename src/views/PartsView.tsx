// Parts browser (P3): every distinct blueprint part AND crafting material
// across the whole checklist as a searchable icon grid — search hits row names
// AND the items that consume them ("which weapons need this blueprint?",
// "what needs this resource?"). Selecting a row lists its consumers; clicking
// one opens the item's detail popup, which is where the farm locations live.

import { useMemo, useState } from "react";
import type { ChecklistEntry } from "../../shared/api";
import IconTile from "../app/IconTile";
import ItemDetail from "../app/ItemDetail";
import Modal from "../app/Modal";
import { filterPartRows, indexParts, type PartFilter } from "../app/partIndex";
import { StageBadge } from "../app/StageBadge";
import { useCompletion } from "../app/useCompletion";

export default function PartsView(): React.ReactElement {
  const { loading, entries, togglePin, toggleExclude } = useCompletion();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PartFilter>("all");
  const [selectedPart, setSelectedPart] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);

  const rows = useMemo(() => indexParts(entries), [entries]);
  const filtered = useMemo(() => filterPartRows(rows, query, filter), [rows, query, filter]);
  const counts = useMemo(() => {
    let parts = 0;
    let missing = 0;
    for (const r of rows) {
      if (r.kind === "part") parts++;
      if (!r.part.owned) missing++;
    }
    return { parts, materials: rows.length - parts, missing };
  }, [rows]);

  // Looked up fresh from `rows` so ownership changes re-render the panel.
  const selectedRow = rows.find((r) => r.part.uniqueName === selectedPart);
  const selectedEntry: ChecklistEntry | undefined = entries.find(
    (e) => e.uniqueName === selectedItem,
  );

  return (
    <section className="flex h-full min-h-0 flex-col">
      <h1 className="font-display shrink-0 text-2xl text-primary">Parts</h1>
      <p className="mt-1 shrink-0 text-sm text-muted" data-testid="parts-summary">
        {counts.parts} blueprints · {counts.materials} materials · {counts.missing} not owned
      </p>

      <div className="mt-3 flex shrink-0 flex-wrap items-center gap-2">
        <input
          type="search"
          data-testid="parts-search"
          placeholder="Search parts or items…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="rounded-lg border border-bg-raised bg-bg-surface px-3 py-1.5 text-sm text-primary placeholder:text-muted focus:border-accent"
        />
        <div role="radiogroup" aria-label="Part filter" className="flex gap-1">
          {(
            [
              { key: "all", label: "All", count: rows.length },
              { key: "part", label: "Parts", count: counts.parts },
              { key: "material", label: "Materials", count: counts.materials },
              { key: "missing", label: "Missing", count: counts.missing },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              role="radio"
              aria-checked={filter === opt.key}
              data-testid={`parts-filter-${opt.key}`}
              onClick={() => setFilter(opt.key)}
              className={`rounded border px-2 py-1 text-xs ${
                filter === opt.key
                  ? "border-accent text-accent"
                  : "border-bg-raised text-muted hover:text-primary"
              }`}
            >
              {opt.label}
              <span data-testid={`parts-count-${opt.key}`} className="ml-1 opacity-70">
                {opt.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {selectedRow && (
        <div
          className="mt-3 shrink-0 rounded-lg border border-bg-raised bg-bg-surface p-3"
          data-testid={`needed-by-${selectedRow.part.uniqueName}`}
        >
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm text-primary">{selectedRow.part.name}</h2>
            <span
              className={selectedRow.part.owned ? "text-xs text-accent" : "text-xs text-warning"}
            >
              {selectedRow.part.owned ? "✔ owned" : "✘ not owned"}
            </span>
            <button
              type="button"
              data-testid="needed-by-close"
              onClick={() => setSelectedPart(null)}
              className="ml-auto rounded border border-bg-raised px-2 py-0.5 text-xs text-muted hover:text-primary"
            >
              Close
            </button>
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Needed by {selectedRow.consumers.length}{" "}
            {selectedRow.consumers.length === 1 ? "item" : "items"} — open one for farm locations.
          </p>
          <ul className="mt-1 flex flex-col gap-0.5">
            {selectedRow.consumers.map((c) => (
              <li key={c.uniqueName}>
                <button
                  type="button"
                  data-testid={`consumer-${c.uniqueName}`}
                  onClick={() => setSelectedItem(c.uniqueName)}
                  className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-bg-raised"
                >
                  <span className="text-primary">{c.name}</span>
                  <StageBadge stage={c.stage} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
        {loading && entries.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Loading parts…</p>
        ) : filtered.length === 0 ? (
          <p className="mt-1 py-2 text-sm text-muted">No parts match.</p>
        ) : (
          <ul
            className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3"
            data-testid="parts-grid"
          >
            {filtered.map((r) => (
              <li key={r.part.uniqueName}>
                <button
                  type="button"
                  data-testid={`parts-${r.part.uniqueName}`}
                  aria-pressed={selectedPart === r.part.uniqueName}
                  onClick={() =>
                    setSelectedPart(selectedPart === r.part.uniqueName ? null : r.part.uniqueName)
                  }
                  className={`flex w-full flex-col items-center gap-1 rounded-lg border p-2 text-center ${
                    selectedPart === r.part.uniqueName
                      ? "border-accent bg-bg-surface"
                      : "border-bg-raised bg-bg-surface hover:border-accent"
                  }`}
                >
                  <IconTile
                    icon={r.part.icon}
                    name={r.part.name}
                    letterTestId={`parts-tile-${r.part.uniqueName}`}
                  />
                  <span className="line-clamp-2 text-xs leading-tight text-primary">
                    {r.part.name}
                  </span>
                  <span className="text-xs text-muted">
                    <span className={r.part.owned ? "text-accent" : "text-warning"}>
                      {r.part.owned ? "✔" : "✘"}
                    </span>{" "}
                    {r.consumers.length} {r.consumers.length === 1 ? "item" : "items"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selectedEntry && (
        <Modal testId="parts-modal" onClose={() => setSelectedItem(null)}>
          <ItemDetail
            entry={selectedEntry}
            onClose={() => setSelectedItem(null)}
            onPin={() => void togglePin(selectedEntry.uniqueName)}
            onExclude={() => void toggleExclude(selectedEntry.uniqueName)}
          />
        </Modal>
      )}
    </section>
  );
}
