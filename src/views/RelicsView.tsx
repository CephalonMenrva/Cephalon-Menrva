// Relics view (SPEC M6.1c, V2 lead feature; popup plan): every relic table
// with drop data, tier-colored ids, owned-state counts and the prime parts
// still needed from it. Clicking a row opens a detail popup with the rewards
// and the missions where the relic drops. Search + needed/owned/missing
// filters, virtualized (800+ rows).

import { useMemo, useState } from "react";
import type { RelicFilter } from "../../shared/api";
import { filterRelicEntries } from "../../main/relics/engine";
import Modal from "../app/Modal";
import RelicDetail from "../app/RelicDetail";
import RelicRow from "../app/RelicRow";
import VirtualList from "../app/VirtualList";
import { useRelics } from "../app/useRelics";

const TIER_TEXT: Record<string, string> = {
  Lith: "text-relic-lith",
  Meso: "text-relic-meso",
  Neo: "text-relic-neo",
  Axi: "text-relic-axi",
  Requiem: "text-relic-requiem",
  Vanguard: "text-relic-vanguard",
};

const FILTERS: { id: RelicFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "needed", label: "Still needed" },
  { id: "owned", label: "Owned" },
  { id: "missing", label: "Not owned" },
];

export default function RelicsView(): React.ReactElement {
  const { loading, view } = useRelics();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RelicFilter>("all");
  const [selected, setSelected] = useState<string | null>(null);

  const rows = useMemo(() => {
    if (!view) return [];
    let out = filterRelicEntries(view.entries, filter);
    const q = query.trim().toLowerCase();
    if (q) {
      out = out.filter(
        (e) =>
          e.id.toLowerCase().includes(q) ||
          e.helps.some((h) => h.itemName.toLowerCase().includes(q)),
      );
    }
    return out;
  }, [view, filter, query]);
  const selectedEntry = view?.entries.find((e) => e.id === selected);

  return (
    <section>
      <h1 className="font-display text-2xl text-primary">Relics</h1>
      {view && (
        <p className="mt-1 text-sm text-muted" data-testid="relics-summary">
          {view.hasInventory
            ? `${view.ownedTables}/${view.totalTables} relic tables owned, ${view.neededTables} still drop something you need`
            : "No inventory loaded — import one in Settings to see which relics you own."}
        </p>
      )}
      {view && view.byTier.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-3 text-xs" data-testid="relics-tiers">
          {view.byTier.map((t) => (
            <span key={t.tier} className={TIER_TEXT[t.tier] ?? "text-muted"}>
              {t.tier} {t.owned}/{t.total}
            </span>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          data-testid="relics-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search relics or rewards…"
          className="w-64 rounded-lg border border-bg-raised bg-bg-deep px-3 py-1.5 text-sm text-primary placeholder:text-muted"
        />
        {FILTERS.map((f) => (
          <button
            key={f.id}
            data-testid={`relics-filter-${f.id}`}
            onClick={() => setFilter(f.id)}
            className={`font-display rounded-lg px-3 py-1.5 text-sm ${
              filter === f.id
                ? "bg-bg-surface text-accent"
                : "text-muted hover:bg-bg-surface hover:text-primary"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {loading && !view ? (
        <p className="mt-4 text-sm text-muted">Loading relics…</p>
      ) : (
        <VirtualList
          items={rows}
          height={560}
          rowHeight={44}
          testId="relic-list"
          renderItem={(e) => <RelicRow key={e.id} entry={e} onSelect={() => setSelected(e.id)} />}
        />
      )}
      {view && rows.length === 0 && (
        <p className="mt-2 text-sm text-muted" data-testid="relics-empty">
          No relics match.
        </p>
      )}
      {selectedEntry && (
        <Modal testId="relics-modal" onClose={() => setSelected(null)}>
          <RelicDetail entry={selectedEntry} onClose={() => setSelected(null)} />
        </Modal>
      )}
    </section>
  );
}
