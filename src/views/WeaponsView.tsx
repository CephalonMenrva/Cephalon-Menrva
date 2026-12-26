// Weapons checklist view (SPEC M4.3; grid redesign M6.5c; detail popup
// M6.7; sidebar category split; crafting-ingredient warnings M6.8): all
// weapon categories in a windowed tile grid; the sidebar can drill into a
// single category (Primary, Secondary, Melee, Archwing, Companion, Modular,
// RailJack). Clicking a card opens a centered detail modal with per-part
// farm info buttons.

import { useMemo, useState } from "react";
import { DEFAULT_SETTINGS, type ChecklistEntry } from "../../shared/api";
import ItemCard from "../app/ItemCard";
import ChecklistToolbar from "../app/ChecklistToolbar";
import ItemDetail from "../app/ItemDetail";
import Modal from "../app/Modal";
import RingLegend from "../app/RingLegend";
import VirtualGrid from "../app/VirtualGrid";
import {
  applyFilters,
  primeCounts,
  stageCounts,
  WEAPON_CATEGORIES,
  WEAPON_CATEGORY_ORDER,
  type PrimeFilter,
  type StageFilter,
} from "../app/checklistFilters";
import { indexIngredientConsumers } from "../app/craftingUsage";
import { useCompletion } from "../app/useCompletion";
import { useSettings } from "../app/useSettings";

interface Props {
  /** Sidebar-selected weapon category (null/undefined = all categories). */
  weaponCategory?: string | null;
}

export default function WeaponsView({ weaponCategory }: Props): React.ReactElement {
  const { loading, summary, entries, usage, togglePin, toggleExclude } = useCompletion();
  const settings = useSettings();
  const showRings = settings?.gridRings ?? DEFAULT_SETTINGS.gridRings;
  const colorBlind = settings?.colorBlindRings ?? DEFAULT_SETTINGS.colorBlindRings;
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<StageFilter>("all");
  const [prime, setPrime] = useState<PrimeFilter>("all");
  const [hideOwned, setHideOwned] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const byCategory = useMemo(
    () =>
      entries.filter(
        (e) =>
          WEAPON_CATEGORIES.has(e.category) && (!weaponCategory || e.category === weaponCategory),
      ),
    [entries, weaponCategory],
  );
  const rows = useMemo(
    () => applyFilters(byCategory, query, stage, prime, hideOwned),
    [byCategory, query, stage, prime, hideOwned],
  );
  const counts = useMemo(() => stageCounts(byCategory), [byCategory]);
  const primes = useMemo(() => primeCounts(byCategory), [byCategory]);
  const consumers = useMemo(() => indexIngredientConsumers(usage, entries), [usage, entries]);
  const selectedEntry: ChecklistEntry | undefined = entries.find((e) => e.uniqueName === selected);
  const activeLabel = WEAPON_CATEGORY_ORDER.find((c) => c.key === weaponCategory)?.label;

  return (
    <section className="flex h-full min-h-0 flex-col">
      <h1 className="font-display shrink-0 text-2xl text-primary" data-testid="weapons-heading">
        Weapons{activeLabel ? <span className="text-muted"> / {activeLabel}</span> : null}
      </h1>
      {summary && (
        <p className="mt-1 shrink-0 text-sm text-muted" data-testid="weapons-percent">
          {summary.hasInventory
            ? `${summary.counts.mastered}/${summary.total} mastered overall`
            : "No inventory loaded — import one in Settings to track progress."}
        </p>
      )}
      <ChecklistToolbar
        testPrefix="weapons"
        query={query}
        stage={stage}
        prime={prime}
        hideOwned={hideOwned}
        onQuery={setQuery}
        onStage={setStage}
        onPrime={setPrime}
        onHideOwned={setHideOwned}
        counts={counts}
        primeCounts={primes}
      />
      {showRings && (
        <RingLegend
          colorBlind={colorBlind}
          testId="weapons-ring-legend"
          className="mt-2 shrink-0"
        />
      )}
      <div className="relative mt-3 min-h-0 flex-1">
        {loading && !summary ? (
          <p className="mt-4 text-sm text-muted">Loading checklist…</p>
        ) : rows.length === 0 ? (
          <p className="mt-1 py-2 text-sm text-muted">No matches.</p>
        ) : (
          <VirtualGrid
            items={rows}
            testId="weapons-grid"
            // Sub-tab drill-in swaps the list wholesale: start each category
            // at its top instead of inheriting the previous scroll position.
            resetKey={weaponCategory ?? "all"}
            renderItem={(e) => (
              <ItemCard
                entry={e}
                testPrefix="weapons"
                selected={e.uniqueName === selected}
                showRings={showRings}
                colorBlind={colorBlind}
                consumers={consumers.get(e.uniqueName)}
                onSelect={() => setSelected(e.uniqueName)}
                onPin={() => void togglePin(e.uniqueName)}
              />
            )}
          />
        )}
      </div>
      {selectedEntry && (
        <Modal testId="weapons-modal" onClose={() => setSelected(null)}>
          <ItemDetail
            entry={selectedEntry}
            consumers={consumers.get(selectedEntry.uniqueName)}
            onClose={() => setSelected(null)}
            onPin={() => void togglePin(selectedEntry.uniqueName)}
            onExclude={() => void toggleExclude(selectedEntry.uniqueName)}
          />
        </Modal>
      )}
    </section>
  );
}
