// Dashboard (SPEC M4.5): headline completion % with a progress bar,
// warframes/weapons sub-bars, per-category progress, next-easiest targets,
// and pinned ("working on") items grouped with per-item progress bars.
// M6.5d: one-time icon-download prompt.

import { useEffect, useMemo, useState } from "react";
import type { AppSettings } from "../../shared/api";
import { useCompletion } from "../app/useCompletion";
import {
  entryProgress,
  groupStats,
  missingParts,
  WEAPON_CATEGORIES,
} from "../app/checklistFilters";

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

  const subBars = useMemo(
    () =>
      summary
        ? [
            {
              key: "warframes",
              label: "Warframes",
              stats: groupStats(summary.byCategory, (c) => c === "warframe"),
            },
            {
              key: "weapons",
              label: "Weapons",
              stats: groupStats(summary.byCategory, (c) => WEAPON_CATEGORIES.has(c)),
            },
          ]
        : [],
    [summary],
  );

  const pinnedGroups = useMemo(() => {
    const pinned = entries.filter((e) => e.pinned);
    return [
      {
        key: "warframes",
        label: "Warframes",
        items: pinned.filter((e) => e.category === "warframe"),
      },
      {
        key: "weapons",
        label: "Weapons",
        items: pinned.filter((e) => WEAPON_CATEGORIES.has(e.category)),
      },
      {
        key: "other",
        label: "Other",
        items: pinned.filter(
          (e) => e.category !== "warframe" && !WEAPON_CATEGORIES.has(e.category),
        ),
      },
    ].filter((g) => g.items.length > 0);
  }, [entries]);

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
            <h2 className="font-display text-sm tracking-wide text-accent">Total completion</h2>
            <div className="font-display text-5xl text-accent" data-testid="dashboard-percent">
              {summary.percent}%
            </div>
            <div
              className="mt-3 h-3 overflow-hidden rounded bg-bg-raised"
              data-testid="dashboard-bar"
            >
              <div
                className="h-3 rounded bg-accent"
                data-testid="dashboard-bar-fill"
                style={{ width: `${summary.percent}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-muted" data-testid="dashboard-counts">
              {summary.counts.mastered} mastered · {summary.counts.built} unmastered ·{" "}
              {summary.counts.partial} parts · {summary.counts.missing} missing of {summary.total}
            </p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {subBars.map((b) => (
                <li key={b.key} data-testid={`subbar-${b.key}`}>
                  <div className="flex justify-between text-sm">
                    <span className="text-primary">{b.label}</span>
                    <span className="text-muted" data-testid={`subbar-${b.key}-pct`}>
                      {b.stats.mastered}/{b.stats.total} · {b.stats.percent}%
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded bg-bg-raised">
                    <div
                      className="h-2 rounded bg-accent"
                      data-testid={`subbar-${b.key}-fill`}
                      style={{ width: `${b.stats.percent}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Pinned targets sit right under the headline: pinning from a
              checklist should be visible on the dashboard without scrolling
              past the category bars (user report, post-v0.3.0). */}
          <div className="mt-4 rounded-lg border border-bg-raised bg-bg-surface p-4">
            <h2 className="font-display text-sm tracking-wide text-accent">
              Pinned targets — what you are working on
            </h2>
            {pinnedGroups.map((g) => (
              <div key={g.key} data-testid={`pinned-group-${g.key}`}>
                <h3 className="mt-3 font-display text-xs tracking-wide text-muted">{g.label}</h3>
                <ul className="mt-1">
                  {g.items.map((e) => {
                    const p = entryProgress(e);
                    return (
                      <li
                        key={e.uniqueName}
                        className="py-1"
                        data-testid={`pinned-${e.uniqueName}`}
                      >
                        <div className="flex items-baseline justify-between text-sm">
                          <span>
                            <span className="text-accent">★</span>{" "}
                            <span className="text-primary">{e.name}</span>{" "}
                            <span className="text-muted">({e.type})</span>
                          </span>
                          <span
                            className="text-xs text-muted"
                            data-testid={`pinned-progress-${e.uniqueName}`}
                          >
                            {p.label}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded bg-bg-raised">
                          <div
                            className={`h-1.5 rounded ${
                              e.stage === "mastered" ? "bg-stage-mastered" : "bg-accent"
                            }`}
                            data-testid={`pinned-bar-${e.uniqueName}`}
                            style={{ width: `${p.percent}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {pinnedGroups.length === 0 && (
              <p className="mt-2 text-sm text-muted">
                Nothing pinned — pin targets from a checklist to track them here.
              </p>
            )}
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
        </>
      )}
    </section>
  );
}
