// Dashboard (SPEC M4.5): headline completion % with a progress bar,
// warframes/weapons sub-bars, per-category progress, next-easiest targets
// (grid of the next 5 — items + still-needed parts, see NextEasiest), and
// pinned ("working on") items as full checklist cards (post-v0.3.0: tiles
// replace the old text rows so a pin looks like the grid, with
// click-through to the detail popup). M6.5d: one-time icon-download prompt.
// P3: the "By category" bars became clickable icon cards that drill into
// the matching view.

import { useEffect, useMemo, useState } from "react";
import { DEFAULT_SETTINGS, type AppSettings } from "../../shared/api";
import type { ViewName } from "../../shared/views";
import ItemCard from "../app/ItemCard";
import ItemDetail from "../app/ItemDetail";
import Modal from "../app/Modal";
import NextEasiest from "../app/NextEasiest";
import RingLegend from "../app/RingLegend";
import { indexIngredientConsumers } from "../app/craftingUsage";
import { groupStats, WEAPON_CATEGORIES } from "../app/checklistFilters";
import { useCompletion } from "../app/useCompletion";

// The engine ranks the ten easiest targets; the dashboard grid shows the
// first five (featuresToAdd.md: "a grid of the next 5 easiest").
const MAX_NEXT_EASIEST = 5;

/** Which view (and weapon category) a dashboard category card drills into. */
function drillFor(category: string): { view: ViewName; category?: string } | null {
  if (category === "warframe") return { view: "warframes" };
  if (WEAPON_CATEGORIES.has(category)) return { view: "weapons", category };
  return null;
}

interface DashboardViewProps {
  /** P3: category-card click-through; omitted in tests / standalone renders. */
  onDrill?: (view: ViewName, category?: string | null) => void;
}

export default function DashboardView({ onDrill }: DashboardViewProps = {}): React.ReactElement {
  const { loading, summary, entries, usage, togglePin, toggleExclude } = useCompletion();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  // Detail-popup target: set by pinned cards AND next-easiest rows, so it is
  // named for the popup rather than the pin.
  const [selectedDetail, setSelectedDetail] = useState<string | null>(null);

  const showRings = settings?.gridRings ?? DEFAULT_SETTINGS.gridRings;
  const colorBlind = settings?.colorBlindRings ?? DEFAULT_SETTINGS.colorBlindRings;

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

  // P2: overall prime breakdown rolled up from the per-category rows.
  // featuresToAdd.md #8: the rollup carries a bar like the sub-bars, so
  // the percent uses the exact groupStats rounding (1 decimal) to keep
  // every dashboard bar in agreement.
  const primeTotals = useMemo(() => {
    if (!summary) return { total: 0, mastered: 0, percent: 0 };
    let total = 0;
    let mastered = 0;
    for (const c of summary.byCategory) {
      total += c.prime.total;
      mastered += c.prime.mastered;
    }
    return {
      total,
      mastered,
      percent: total === 0 ? 0 : Math.round((mastered / total) * 1000) / 10,
    };
  }, [summary]);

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

  const consumers = useMemo(() => indexIngredientConsumers(usage, entries), [usage, entries]);
  // Detail popup target: looked up fresh from `entries` so a pin/unpin
  // toggled inside the popup re-renders against live data.
  const selectedDetailEntry = entries.find((e) => e.uniqueName === selectedDetail);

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

      {summary && (
        <>
          {/* Completion numbers are meaningless without an inventory — every
              stage would read "missing" — so the headline, category bars and
              next-easiest list stay gated on hasInventory. */}
          {summary.hasInventory && (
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
              {primeTotals.total > 0 && (
                <div className="mt-2" data-testid="dashboard-prime">
                  <div className="flex justify-between text-sm">
                    <span className="text-primary">Prime variants</span>
                    <span className="text-muted" data-testid="dashboard-prime-count">
                      {primeTotals.mastered}/{primeTotals.total} mastered
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded bg-bg-raised">
                    <div
                      className="h-2 rounded bg-accent"
                      data-testid="dashboard-prime-fill"
                      style={{ width: `${primeTotals.percent}%` }}
                    />
                  </div>
                </div>
              )}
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
          )}

          {/* Pinned targets sit right under the headline: pinning from a
              checklist should be visible on the dashboard without scrolling
              past the category bars (user report, post-v0.3.0). A pin is a
              user override joined onto item-DB entries, so it needs no
              inventory: the section renders even before the first import
              (bug report: pins invisible on a fresh install), with the same
              all-"missing" stage visuals as the checklist grids. Full
              ItemCard tiles — same look as the grids, with the pin star
              doubling as an unpin control here. */}
          <div className="mt-4 rounded-lg border border-bg-raised bg-bg-surface p-4">
            <h2 className="font-display text-sm tracking-wide text-accent">
              Pinned targets — what you are working on
            </h2>
            {showRings && (
              <RingLegend colorBlind={colorBlind} testId="pinned-ring-legend" className="mt-2" />
            )}
            {pinnedGroups.map((g) => (
              <div key={g.key} data-testid={`pinned-group-${g.key}`}>
                <h3 className="mt-3 font-display text-xs tracking-wide text-muted">{g.label}</h3>
                <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
                  {g.items.map((e) => (
                    <li key={e.uniqueName} className="h-44" data-testid={`pinned-${e.uniqueName}`}>
                      <ItemCard
                        entry={e}
                        testPrefix="pinnedcard"
                        selected={false}
                        showRings={showRings}
                        colorBlind={colorBlind}
                        consumers={consumers.get(e.uniqueName)}
                        onSelect={() => setSelectedDetail(e.uniqueName)}
                        onPin={() => void togglePin(e.uniqueName)}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {pinnedGroups.length === 0 && (
              <p className="mt-2 text-sm text-muted">
                Nothing pinned — pin targets from a checklist to track them here.
              </p>
            )}
          </div>

          {summary.hasInventory && (
            <>
              {/* P3: per-category icon cards (letter tile like the sidebar
                  nav) replace the old bar list — same numbers, clickable to
                  drill into the Warframes view or the Weapons view filtered
                  to that category. */}
              <div className="mt-4 rounded-lg border border-bg-raised bg-bg-surface p-4">
                <h2 className="font-display text-sm tracking-wide text-accent">By category</h2>
                <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
                  {summary.byCategory.map((c) => {
                    const drill = drillFor(c.category);
                    return (
                      <li key={c.category} data-testid={`category-${c.category}`}>
                        <button
                          type="button"
                          data-testid={`category-card-${c.category}`}
                          disabled={!drill || !onDrill}
                          onClick={() => {
                            if (drill && onDrill) onDrill(drill.view, drill.category ?? null);
                          }}
                          className="flex w-full flex-col gap-1.5 rounded-lg border border-bg-raised bg-bg-deep p-3 text-left enabled:hover:border-accent disabled:cursor-default"
                        >
                          <span className="flex items-center gap-2">
                            <span
                              aria-hidden
                              className="font-display grid h-8 w-8 shrink-0 place-items-center rounded border border-bg-raised bg-bg-surface text-sm text-accent"
                            >
                              {c.category.slice(0, 1).toUpperCase()}
                            </span>
                            <span className="font-display text-sm capitalize text-primary">
                              {c.category}
                            </span>
                          </span>
                          <span
                            className="text-xs text-muted"
                            data-testid={`category-counts-${c.category}`}
                          >
                            {c.counts.mastered}/{c.total} · {c.percent}%
                          </span>
                          <span className="h-1.5 w-full rounded bg-bg-raised">
                            <span
                              className="block h-1.5 rounded bg-accent"
                              style={{ width: `${c.percent}%` }}
                            />
                          </span>
                          {c.prime.total > 0 && (
                            <span
                              className="text-xs text-muted"
                              data-testid={`category-prime-${c.category}`}
                            >
                              prime {c.prime.mastered}/{c.prime.total}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Next-easiest grid (featuresToAdd.md): the five easiest
                  unmastered targets with their still-needed parts beside
                  the item art. Rows open the shared detail popup. */}
              <NextEasiest
                entries={summary.easiest.slice(0, MAX_NEXT_EASIEST)}
                onSelect={(uniqueName) => setSelectedDetail(uniqueName)}
              />
            </>
          )}

          {selectedDetailEntry && (
            <Modal testId="detail-modal" onClose={() => setSelectedDetail(null)}>
              <ItemDetail
                entry={selectedDetailEntry}
                consumers={consumers.get(selectedDetailEntry.uniqueName)}
                onClose={() => setSelectedDetail(null)}
                onPin={() => void togglePin(selectedDetailEntry.uniqueName)}
                onExclude={() => void toggleExclude(selectedDetailEntry.uniqueName)}
              />
            </Modal>
          )}
        </>
      )}
    </section>
  );
}
