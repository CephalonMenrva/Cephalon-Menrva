// Excluded view (docs/excludedViewPlan.md): the review/undo surface for user
// exclusions. Cards are the same ItemCard tiles as every checklist view; the
// detail popup's Exclude button becomes Restore (setCompletionExclude is a
// toggle, so the same IPC flips the item back). Newest first.

import { useState } from "react";
import { DEFAULT_SETTINGS, type ChecklistEntry } from "../../shared/api";
import ItemCard from "../app/ItemCard";
import ItemDetail from "../app/ItemDetail";
import Modal from "../app/Modal";
import RingLegend from "../app/RingLegend";
import VirtualGrid from "../app/VirtualGrid";
import { useCompletion } from "../app/useCompletion";
import { useSettings } from "../app/useSettings";

export default function ExcludedView(): React.ReactElement {
  const { loading, summary, excluded, togglePin, toggleExclude } = useCompletion();
  const settings = useSettings();
  const showRings = settings?.gridRings ?? DEFAULT_SETTINGS.gridRings;
  const colorBlind = settings?.colorBlindRings ?? DEFAULT_SETTINGS.colorBlindRings;
  const [selected, setSelected] = useState<string | null>(null);

  const selectedEntry: ChecklistEntry | undefined = excluded.find((e) => e.uniqueName === selected);

  const countLine =
    excluded.length === 0
      ? "Nothing excluded — exclude an item from its detail popup and it lands here."
      : `${excluded.length} item${excluded.length === 1 ? "" : "s"} hidden from your checklists — Restore brings ${excluded.length === 1 ? "it" : "them"} back.`;

  return (
    <section className="flex h-full min-h-0 flex-col">
      <h1 className="font-display shrink-0 text-2xl text-primary">Excluded</h1>
      {summary && (
        <p className="mt-1 shrink-0 text-sm text-muted" data-testid="excluded-count">
          {countLine}
        </p>
      )}
      {showRings && (
        <RingLegend
          colorBlind={colorBlind}
          testId="excluded-ring-legend"
          className="mt-2 shrink-0"
        />
      )}
      {loading && !summary ? (
        <p className="mt-4 text-sm text-muted">Loading…</p>
      ) : (
        excluded.length > 0 && (
          <div className="relative mt-3 min-h-0 flex-1">
            <VirtualGrid
              items={excluded}
              testId="excluded-grid"
              renderItem={(e) => (
                <ItemCard
                  entry={e}
                  testPrefix="excluded"
                  selected={e.uniqueName === selected}
                  showRings={showRings}
                  colorBlind={colorBlind}
                  onSelect={() => setSelected(e.uniqueName)}
                  onPin={() => void togglePin(e.uniqueName)}
                />
              )}
            />
          </div>
        )
      )}
      {selectedEntry && (
        <Modal testId="excluded-modal" onClose={() => setSelected(null)}>
          <ItemDetail
            entry={selectedEntry}
            variant="excluded"
            onClose={() => setSelected(null)}
            onPin={() => void togglePin(selectedEntry.uniqueName)}
            onExclude={() => void toggleExclude(selectedEntry.uniqueName)}
          />
        </Modal>
      )}
    </section>
  );
}
