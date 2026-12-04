// Dashboard (SPEC M4.5): headline completion %, per-category progress,
// next-easiest targets, pinned list. M6.5d: one-time icon-download prompt.

import { useEffect, useState } from "react";
import type { AppSettings } from "../../shared/api";
import { useCompletion } from "../app/useCompletion";
import { missingParts } from "../app/checklistFilters";

function priceLabel(price: number | null): string {
  return price == null ? "" : ` · ${price.toLocaleString()} ‡`;
}

export default function DashboardView(): React.ReactElement {
  const { loading, summary, entries } = useCompletion();
  const [settings, setSettings] = useState<AppSettings | null>(null);

  useEffect(() => {
    if (!window.api) return;
    void window.api.getSettings().then(setSettings);
  }, []);

  const markIconsAsked = async (download: boolean): Promise<void> => {
    if (!window.api) return;
    setSettings(await window.api.setSettings({ iconPrefetchAsked: true }));
    if (download) void window.api.prefetchIcons();
  };

  const showIconPrompt =
    settings !== null && !settings.iconPrefetchAsked && entries.some((e) => e.icon !== null);

  return (
    <section>
      <h1 className="font-display text-2xl text-primary">Dashboard</h1>

      {showIconPrompt && (
        <div
          className="mt-4 rounded-lg border border-accent bg-bg-surface p-4"
          data-testid="icon-prompt"
        >
          <p className="text-sm text-primary">
            Item tiles can show artwork for every warframe and weapon. Download the icon set once
            (~85 MB) and browsing works offline; icons also load on demand.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              data-testid="icon-prompt-download"
              onClick={() => void markIconsAsked(true)}
              className="rounded-lg border border-accent bg-accent px-3 py-2 text-sm text-bg-base"
            >
              Download all icons now
            </button>
            <button
              type="button"
              data-testid="icon-prompt-later"
              onClick={() => void markIconsAsked(false)}
              className="rounded-lg border border-bg-raised px-3 py-2 text-sm text-muted hover:text-primary"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {!summary && (
        <p className="mt-4 text-sm text-muted">
          {loading ? "Loading completion data…" : "No completion data — bridge unavailable."}
        </p>
      )}

      {summary && !summary.hasInventory && (
        <p
          className="mt-4 rounded-lg border border-accent bg-bg-surface p-4 text-sm text-primary"
          data-testid="dashboard-empty"
        >
          No inventory loaded yet. Open Settings and import your inventory (or refresh from the
          game) to start tracking completion.
        </p>
      )}

      {summary && summary.hasInventory && (
        <>
          <div
            className="mt-4 rounded-lg border border-bg-raised bg-bg-surface p-6"
            data-testid="dashboard-headline"
          >
            <div className="font-display text-5xl text-accent" data-testid="dashboard-percent">
              {summary.percent}%
            </div>
            <p className="mt-1 text-sm text-muted" data-testid="dashboard-counts">
              {summary.counts.mastered} mastered · {summary.counts.built} unmastered ·{" "}
              {summary.counts.partial} parts · {summary.counts.missing} missing of {summary.total}
            </p>
          </div>

          <div className="mt-4 rounded-lg border border-bg-raised bg-bg-surface p-4">
            <h2 className="font-display text-sm tracking-wide text-accent">By category</h2>
            <ul className="mt-2 space-y-2">
              {summary.byCategory.map((c) => (
                <li key={c.category} className="text-sm" data-testid={`category-${c.category}`}>
                  <div className="flex justify-between">
                    <span className="capitalize text-primary">{c.category}</span>
                    <span className="text-muted">
                      {c.counts.mastered}/{c.total} · {c.percent}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 rounded bg-bg-raised">
                    <div className="h-1.5 rounded bg-accent" style={{ width: `${c.percent}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 rounded-lg border border-bg-raised bg-bg-surface p-4">
            <h2 className="font-display text-sm tracking-wide text-accent">Next easiest targets</h2>
            <ol className="mt-2 list-decimal pl-5 text-sm">
              {summary.easiest.map((e) => (
                <li key={e.uniqueName} className="py-0.5" data-testid={`easiest-${e.uniqueName}`}>
                  <span className="text-primary">{e.name}</span>
                  <span className="text-muted">
                    {e.parts.length > 0 && ` · ${missingParts(e).length} parts missing`}
                    {priceLabel(e.buildPrice)}
                  </span>
                </li>
              ))}
              {summary.easiest.length === 0 && (
                <li className="text-muted">Everything is mastered.</li>
              )}
            </ol>
          </div>

          <div className="mt-4 rounded-lg border border-bg-raised bg-bg-surface p-4">
            <h2 className="font-display text-sm tracking-wide text-accent">Pinned targets</h2>
            <ul className="mt-2 text-sm">
              {entries
                .filter((e) => e.pinned)
                .map((e) => (
                  <li key={e.uniqueName} className="py-0.5" data-testid={`pinned-${e.uniqueName}`}>
                    <span className="text-accent">★</span>{" "}
                    <span className="text-primary">{e.name}</span>{" "}
                    <span className="text-muted">({e.stage})</span>
                  </li>
                ))}
              {!entries.some((e) => e.pinned) && (
                <li className="text-muted">Nothing pinned — pin targets from a checklist.</li>
              )}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
