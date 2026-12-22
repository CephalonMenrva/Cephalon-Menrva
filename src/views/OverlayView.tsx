// Relic-picker overlay panel (SPEC M6.3b): rendered in a small frameless
// always-on-top window while the in-game relic picker is open. Ownership +
// "still needed" only — no prices, no OCR (SPEC §9 M6.3 scope). 2026-12-20:
// transparent, draggable panel; owned relics only; list follows the
// relicOverlayFilter setting.

import { useEffect, useState } from "react";
import { OVERLAY_ERAS } from "../../main/util/overlayPolicy";
import type { OverlayEra, RelicOverlayFilter, RelicView } from "../../shared/api";
import RelicRow from "../app/RelicRow";
import { effectiveTier, overlayEntries, overlayHeader } from "../app/overlayLogic";

export default function OverlayView(): React.ReactElement {
  const [view, setView] = useState<RelicView | null>(null);
  const [tier, setTier] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RelicOverlayFilter>("all");
  const [era, setEra] = useState<OverlayEra>("auto");

  useEffect(() => {
    const api = window.api;
    if (!api) return;
    const readSettings = (): void => {
      void api.getSettings().then((s) => {
        setFilter(s.relicOverlayFilter);
        setEra(s.relicOverlayEra);
      });
    };
    readSettings();
    void api.getRelicView().then(setView);
    // 2026-12-21: Esc (or h) hides the overlay — the game logs nothing when
    // the relic screen is left back to the hub, so the player needs a
    // keystroke as fast as the ✕ button.
    const onKey = (e: KeyboardEvent): void => {
      // typing in the search box must never trigger the hotkeys
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "Escape" || e.key.toLowerCase() === "h") api.hideOverlay();
    };
    window.addEventListener("keydown", onKey);
    const unsubscribe = api.onOverlayEvent((ev) => {
      if (ev.kind !== "open") return; // hide is handled by the main process
      setTier(ev.tier);
      setQuery(""); // every picker session starts with a clean filter
      void api.getRelicView().then(setView); // inventory may have changed
      readSettings();
    });
    return () => {
      window.removeEventListener("keydown", onKey);
      unsubscribe();
    };
  }, []);

  // 2026-12-21: pre-mission relic screens carry no mission tag in EE.log, so
  // when auto-detection is silent the player locks the era with a chip.
  const locked = tier === null && era !== "auto";
  const active = effectiveTier(tier, era);
  const rows = overlayEntries(view, active, query, filter);

  return (
    <div
      data-testid="overlay-root"
      style={{ WebkitAppRegion: "drag" } as React.CSSProperties} // whole panel drags; the search box below opts out
      className="flex h-screen flex-col overflow-hidden rounded-lg border border-bg-raised/60 bg-transparent p-3"
    >
      <div className="flex items-start justify-between gap-2">
        <h1 data-testid="overlay-tier" className="font-display text-base tracking-wide text-accent">
          {overlayHeader(active, locked)}
        </h1>
        {/* 2026-12-21: instant manual hide — EE.log gives no close signal
            when the picker is left back to the hub (only the next UI logs). */}
        <button
          aria-label="Hide overlay"
          data-testid="overlay-hide"
          onClick={() => window.api?.hideOverlay()}
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
          className="rounded-md border border-bg-raised px-1.5 text-sm leading-tight text-muted hover:border-accent hover:text-accent"
        >
          ✕
        </button>
      </div>
      {tier === null && (
        <div
          data-testid="overlay-era-chips"
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
          className="mt-2 flex flex-wrap items-center gap-1"
        >
          {/* 2026-12-21: labelled + larger — this row is the only way to
              limit the list on pre-mission screens (EE.log has no era
              signal there), so it must not be easy to miss. */}
          <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
            Era
          </span>
          {OVERLAY_ERAS.map((e) => (
            <button
              key={e}
              role="radio"
              aria-checked={era === e}
              data-testid={`overlay-era-${e}`}
              onClick={() => {
                setEra(e); // instant feedback; the setting persists for next time
                void window.api?.setSettings({ relicOverlayEra: e });
              }}
              className={`rounded-md border px-2 py-0.5 text-xs leading-tight ${
                era === e ? "border-accent text-accent" : "border-bg-raised text-muted"
              }`}
            >
              {e === "auto" ? "Auto" : e}
            </button>
          ))}
        </div>
      )}
      <input
        data-testid="overlay-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter relics or rewards…"
        style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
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
