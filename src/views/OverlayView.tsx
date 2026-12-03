// Relic-picker overlay panel (SPEC M6.3b): rendered in a small frameless
// always-on-top window while the in-game relic picker is open. Ownership +
// "still needed" only — no prices, no OCR (SPEC §9 M6.3 scope).

import { useEffect, useState } from "react";
import type { RelicView } from "../../shared/api";
import RelicRow from "../app/RelicRow";
import { overlayEntries, overlayHeader } from "../app/overlayLogic";

export default function OverlayView(): React.ReactElement {
  const [view, setView] = useState<RelicView | null>(null);
  const [tier, setTier] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const api = window.api;
    if (!api) return;
    void api.getRelicView().then(setView);
    return api.onOverlayEvent((ev) => {
      if (ev.kind !== "open") return; // hide is handled by the main process
      setTier(ev.tier);
      setQuery(""); // every picker session starts with a clean filter
      void api.getRelicView().then(setView); // inventory may have changed
    });
  }, []);

  const rows = overlayEntries(view, tier, query);

  return (
    <div
      data-testid="overlay-root"
      className="flex h-screen flex-col overflow-hidden bg-bg-base p-3"
    >
      <h1 data-testid="overlay-tier" className="font-display text-base tracking-wide text-accent">
        {overlayHeader(tier)}
      </h1>
      <input
        data-testid="overlay-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter relics or rewards…"
        className="mt-2 w-full rounded-lg border border-bg-raised bg-bg-deep px-2 py-1 text-sm text-primary placeholder:text-muted"
      />
      {view && !view.hasInventory && (
        <p data-testid="overlay-no-inv" className="mt-2 text-xs text-muted">
          No inventory loaded — import one in Settings to see what you own.
        </p>
      )}
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
        {rows.map((e) => (
          <RelicRow key={e.id} entry={e} />
        ))}
        {rows.length === 0 && (
          <p data-testid="overlay-empty" className="mt-2 text-sm text-muted">
            Nothing still needed here.
          </p>
        )}
      </div>
    </div>
  );
}
