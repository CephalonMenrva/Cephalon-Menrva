// Relics view (SPEC M6.1c, V2 lead feature; relic-grid stage): every relic
// table with drop data as a WFHelper-style tile grid — tier-colored table id
// art, owned-state counts and the prime parts still needed. Clicking a tile
// opens a detail popup with the rewards and the missions where the relic
// drops. Search + needed/owned/missing filters, windowed (800+ tiles).

import { useMemo, useState } from "react";
import type { RelicFilter } from "../../shared/api";
import { filterRelicEntries } from "../../main/relics/engine";
import Modal from "../app/Modal";
import RelicDetail from "../app/RelicDetail";
import RelicTile from "../app/RelicTile";
import VirtualGrid from "../app/VirtualGrid";
import { TIER_TEXT } from "../app/relicTiers";
import { useRelics } from "../app/useRelics";

const FILTERS: { id: RelicFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "needed", label: "Still needed" },
  { id: "owned", label: "Owned" },
  { id: "missing", label: "Not owned" },
];

export default function RelicsView(): React.ReactElement {
  const { loading, view, error } = useRelics();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RelicFilter>("all");
  const [selected, setSelected] = useState<string | null>(null);

  const rows = useMemo(() => {
    if (!view) return [];
    let out = filterRelicEntries(view.entries, filter);
    const q = query.trim().toLowerCase();
    if (q) {
      // Search the FULL drop list, not just what's still needed — finding
      // which relic drops an item you already own is a legit lookup.
      out = out.filter(
        (e) =>
          e.id.toLowerCase().includes(q) ||
          e.rewards.some((r) => r.itemName.toLowerCase().includes(q)),
      );
    }
    return out;
  }, [view, filter, query]);
  const selectedEntry = view?.entries.find((e) => e.id === selected);

  return (
    <section className="flex h-full min-h-0 flex-col">
      <h1 className="font-display shrink-0 text-2xl text-primary">Relics</h1>
      {view && (
        <p className="mt-1 shrink-0 text-sm text-muted" data-testid="relics-summary">
          {view.hasInventory
            ? `${view.ownedTables}/${view.totalTables} relic tables owned, ${view.neededTables} still drop something you need`
            : "No inventory loaded — import one in Settings to see which relics you own."}
        </p>
      )}
      {view && view.byTier.length > 0 && (
        <div className="mt-2 flex shrink-0 flex-wrap gap-3 text-xs" data-testid="relics-tiers">
          {view.byTier.map((t) => (
            <span key={t.tier} className={TIER_TEXT[t.tier] ?? "text-muted"}>
              {t.tier} {t.owned}/{t.total}
            </span>
          ))}
        </div>
      )}
      <div className="mt-3 flex shrink-0 flex-wrap items-center gap-2">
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
      <div className="relative mt-3 min-h-0 flex-1">
        {error && !view ? (
          // The relic tables ship as a separate bundled resource; if the
          // load failed (missing file, IPC error) say so instead of spinning.
          <p className="mt-4 text-sm text-danger" data-testid="relics-error">
            Could not load relic data: {error}
          </p>
        ) : loading && !view ? (
          <p className="mt-4 text-sm text-muted">Loading relics…</p>
        ) : rows.length === 0 ? (
          <p className="mt-1 py-2 text-sm text-muted" data-testid="relics-empty">
            No relics match.
          </p>
        ) : (
          <VirtualGrid
            items={rows}
            testId="relics-grid"
            renderItem={(e) => (
              <RelicTile
                entry={e}
                selected={e.id === selected}
                onSelect={() => setSelected(e.id)}
              />
            )}
          />
        )}
      </div>
      {selectedEntry && (
        <Modal testId="relics-modal" onClose={() => setSelected(null)}>
          <RelicDetail
            key={selectedEntry.id}
            entry={selectedEntry}
            onClose={() => setSelected(null)}
          />
        </Modal>
      )}
    </section>
  );
}
