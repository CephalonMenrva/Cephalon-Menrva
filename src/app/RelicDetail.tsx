// Relic detail popup (popup plan): tier badge, owned Exceptional/Intact/
// Flawless/Radiant counts, the FULL drop list (already-acquired rewards get
// a ✓ owned indicator), and an ⓘ button that expands the missions where the
// relic itself drops. Those rows come from the drop index under
// "<Tier> <table> Relic" — relics that are vaulted simply have no rows.
//
// Odds panel (M6.1d, docs/relicOddsPlan.md): every reward you still need
// with per-state data expands into a refinement-state confidence table —
// how many runs it statistically takes to land that reward. The math is the
// geometric distribution from shared/relicMath (each crack is an independent
// roll; there is no pity system, so "guarantee" means confidence). All of it
// is renderer-side: chances ride along on RelicReward, sums on RelicEntry.

import { Fragment, useState } from "react";
import type { DropRow, RelicEntry, RelicReward, RelicState } from "../../shared/api";
import {
  CONFIDENCE_LADDER,
  confidenceForRuns,
  expectedRuns,
  normalizeChance,
  runsForConfidence,
} from "../../shared/relicMath";
import RelicArt from "./RelicArt";

const TIER_TEXT: Record<string, string> = {
  Lith: "text-relic-lith border-relic-lith",
  Meso: "text-relic-meso border-relic-meso",
  Neo: "text-relic-neo border-relic-neo",
  Axi: "text-relic-axi border-relic-axi",
  Requiem: "text-relic-requiem border-relic-requiem",
  Vanguard: "text-relic-vanguard border-relic-vanguard",
};

const STATE_ORDER: { state: string; letter: string }[] = [
  { state: "Exceptional", letter: "E" },
  { state: "Intact", letter: "I" },
  { state: "Flawless", letter: "F" },
  { state: "Radiant", letter: "R" },
];

/** Quality order (best → worst): drives the odds state selector and default. */
const QUALITY_STATES: { state: RelicState; letter: string }[] = [
  { state: "Radiant", letter: "R" },
  { state: "Flawless", letter: "F" },
  { state: "Exceptional", letter: "E" },
  { state: "Intact", letter: "I" },
];

const MAX_LOCATIONS = 8;

function locationLine(r: DropRow): string {
  const bits = [r.gameMode ?? "Mission", r.place];
  if (r.rotation) bits.push(`Rotation ${r.rotation}`);
  if (r.chance != null) bits.push(`${r.chance}%`);
  return bits.join(" · ");
}

/** Refinement states this reward carries data for (ETERNA: Intact only). */
function rewardStates(h: RelicReward): RelicState[] {
  return QUALITY_STATES.map((q) => q.state).filter((s) => h.chances[s] !== undefined);
}

/**
 * Per-crack chance (fraction) of a reward in one state. Normalized by the
 * table's raw sum so gapped tables (Meso D1 sums to 74.66) still add up;
 * raw values stay on screen, the math uses the fraction.
 */
function stateChance(h: RelicReward, entry: RelicEntry, state: RelicState): number {
  return normalizeChance(h.chances[state] ?? 0, entry.chanceSums[state] ?? 0);
}

/** Selector default: best state owned, else Intact, else the best present. */
function defaultOddsState(states: RelicState[], owned: Record<string, number>): RelicState {
  const ownedBest = states.find((s) => (owned[s] ?? 0) > 0);
  if (ownedBest !== undefined) return ownedBest;
  return states.includes("Intact") ? "Intact" : states[0];
}

/** Run counts with thousands separators (plan §6: worst case is a few K). */
const fmtRuns = (n: number): string => n.toLocaleString("en-US");

/** Raw chance as "25.33" / "9.5" / "2" — trailing zeros stripped. */
const fmtPct = (raw: number): string => String(Number(raw.toFixed(2)));

/** Collapsed one-liner on the reward row (plan §5). */
function oddsSummary(p: number, state: RelicState): string {
  if (!(p > 0)) return "never drops from this relic";
  return `≈${fmtRuns(Math.round(expectedRuns(p)))} runs · 90% ≤${fmtRuns(
    runsForConfidence(p, 0.9),
  )} (${state})`;
}

function OddsPanel({
  reward,
  entry,
  state,
  onPick,
}: {
  reward: RelicReward;
  entry: RelicEntry;
  state: RelicState;
  onPick(s: RelicState): void;
}): React.ReactElement {
  const states = rewardStates(reward);
  const raw = reward.chances[state];
  const sum = entry.chanceSums[state];
  const p = normalizeChance(raw ?? 0, sum ?? 0);
  const owned = entry.own.states[state] ?? 0;
  const gapped = sum !== undefined && Math.abs(sum - 100) > 0.5;
  // raw/sum present and positive -> the geometric math is meaningful.
  const usable = raw !== undefined && sum !== undefined && sum > 0 && raw > 0;
  return (
    <div
      className="mt-2 rounded border border-bg-raised bg-bg-base p-2"
      data-testid={`relic-odds-${entry.id}-${reward.key}`}
    >
      <div className="flex flex-wrap items-center gap-1">
        {states.map((s) => {
          const letter = QUALITY_STATES.find((q) => q.state === s)?.letter ?? "?";
          const selected = s === state;
          return (
            <button
              key={s}
              type="button"
              data-testid={`relic-odds-state-${entry.id}-${reward.key}-${s}`}
              aria-pressed={selected}
              title={`Odds when cracking a ${s} copy`}
              onClick={() => onPick(s)}
              className={`rounded border px-1.5 py-0.5 text-xs ${
                selected
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-bg-raised text-muted hover:border-accent hover:text-accent"
              }`}
            >
              {letter} {entry.own.states[s] ?? 0}
            </button>
          );
        })}
      </div>
      {usable ? (
        <>
          <p
            className="mt-2 text-xs text-muted"
            data-testid={`relic-odds-rate-${entry.id}-${reward.key}`}
          >
            {fmtPct(raw)}% per {state} crack
            {gapped ? ` — table sums to ${fmtPct(sum)}%, odds normalized` : ""}
          </p>
          {owned > 0 && (
            <p
              className="mt-1 text-xs text-primary"
              data-testid={`relic-odds-owned-${entry.id}-${reward.key}`}
            >
              You own {owned} {state} → {(confidenceForRuns(p, owned) * 100).toFixed(1)}% chance at
              least one has it.
            </p>
          )}
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
            <dt className="text-muted">Average</dt>
            <dd>{fmtRuns(Math.round(expectedRuns(p)))} runs</dd>
            {CONFIDENCE_LADDER.map((c) => (
              <Fragment key={c}>
                <dt className="text-muted">
                  {c === 0.5 ? "50% (median)" : `${Math.round(c * 100)}% confidence`}
                </dt>
                <dd>{fmtRuns(runsForConfidence(p, c))} runs</dd>
              </Fragment>
            ))}
          </dl>
        </>
      ) : (
        <p className="mt-2 text-xs text-muted">
          No usable {state} chance for this reward — upstream data gap.
        </p>
      )}
    </div>
  );
}

export default function RelicDetail({
  entry,
  onClose,
}: {
  entry: RelicEntry;
  onClose(): void;
}): React.ReactElement {
  // Locations are fetched lazily on the first ⓘ click: cheap (local IPC) and
  // it lets the "Loading…" branch actually show for one frame.
  const [locations, setLocations] = useState<DropRow[] | null>(null);
  const [showLocations, setShowLocations] = useState(false);
  // Odds panels (M6.1d): one reward expanded at a time; state picks persist
  // while the popup is open so the collapsed summary keeps the last choice.
  const [oddsKey, setOddsKey] = useState<string | null>(null);
  const [statePicks, setStatePicks] = useState<Partial<Record<string, RelicState>>>({});

  const toggleLocations = () => {
    setShowLocations((v) => !v);
    const api = window.api;
    if (locations === null && api) {
      void api.getDropSources(`${entry.id} Relic`, MAX_LOCATIONS).then(setLocations);
    }
  };

  return (
    <div
      className="rounded-lg border border-accent bg-bg-surface p-4"
      data-testid={`relic-detail-${entry.id}`}
    >
      <div className="flex items-center gap-2">
        {entry.icon !== null && (
          <RelicArt icon={entry.icon} className="h-10 w-10 shrink-0 object-contain">
            <span aria-hidden />
          </RelicArt>
        )}
        <span
          className={`font-display rounded border px-2 py-0.5 text-lg ${
            TIER_TEXT[entry.tier] ?? "border-bg-raised text-muted"
          }`}
        >
          {entry.id}
        </span>
        <span className="text-sm text-muted" data-testid={`relic-detail-own-${entry.id}`}>
          {entry.own.anyOwned
            ? STATE_ORDER.filter((s) => (entry.own.states[s.state] ?? 0) > 0)
                .map((s) => `${s.letter} ${entry.own.states[s.state]}`)
                .join(" · ")
            : "not owned"}
        </span>
        <button
          type="button"
          data-testid={`relic-info-${entry.id}`}
          aria-label={`Mission locations for ${entry.id}`}
          aria-expanded={showLocations}
          title="Where this relic drops"
          onClick={toggleLocations}
          className={`ml-auto rounded-full border px-2 py-0.5 text-xs ${
            showLocations
              ? "border-accent bg-accent/10 text-accent"
              : "border-bg-raised text-muted hover:border-accent hover:text-accent"
          }`}
        >
          i
        </button>
        <button
          type="button"
          data-testid={`relic-detail-close-${entry.id}`}
          onClick={onClose}
          className="rounded border border-bg-raised px-2 py-1 text-xs text-muted hover:text-primary"
        >
          Close
        </button>
      </div>

      <h3 className="mt-3 font-display text-xs tracking-wide text-accent">Drops from this relic</h3>
      {entry.rewards.length > 0 ? (
        <ul className="mt-1 space-y-1 text-sm" data-testid={`relic-detail-rewards-${entry.id}`}>
          {entry.rewards.map((r) => {
            // Already-acquired drops: dimmed name + ✓ indicator. Showing the
            // full list beats showing only the remainder — you can see what
            // you've already cracked out of this table.
            if (r.owned) {
              return (
                <li key={r.key}>
                  <div className="flex items-center gap-2">
                    <span className="text-muted">{r.itemName}</span>
                    <span
                      className="text-xs text-success"
                      data-testid={`relic-owned-${entry.id}-${r.key}`}
                    >
                      ✓ owned
                    </span>
                    <span className="text-xs text-muted">
                      {[r.rarity, r.chance !== null ? `${r.chance}% (Intact)` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                </li>
              );
            }
            const states = rewardStates(r);
            // Legacy rows (no per-state data, or a null Intact chance) keep
            // the plain "13.5% (Intact)" tag and get no odds panel (plan §6).
            const hasOdds = r.chance !== null && states.length > 0;
            const state = hasOdds
              ? (statePicks[r.key] ?? defaultOddsState(states, entry.own.states))
              : "Intact";
            const p = hasOdds ? stateChance(r, entry, state) : 0;
            return (
              <li key={r.key}>
                <div className="flex items-center gap-2">
                  <span className="text-primary">{r.itemName}</span>
                  {hasOdds ? (
                    <span
                      className="text-xs text-muted"
                      data-testid={`relic-odds-summary-${entry.id}-${r.key}`}
                    >
                      {r.rarity ? `${r.rarity} · ` : ""}
                      {oddsSummary(p, state)}
                    </span>
                  ) : (
                    <span className="text-xs text-muted">
                      {[r.rarity, r.chance !== null ? `${r.chance}% (Intact)` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                  {hasOdds && (
                    <button
                      type="button"
                      data-testid={`relic-odds-toggle-${entry.id}-${r.key}`}
                      aria-label={`Run odds for ${r.itemName}`}
                      aria-expanded={oddsKey === r.key}
                      title="How many runs until this drops?"
                      onClick={() => setOddsKey((k) => (k === r.key ? null : r.key))}
                      className={`ml-auto rounded-full border px-2 py-0.5 text-xs ${
                        oddsKey === r.key
                          ? "border-accent bg-accent/10 text-accent"
                          : "border-bg-raised text-muted hover:border-accent hover:text-accent"
                      }`}
                    >
                      ?
                    </button>
                  )}
                </div>
                {hasOdds && oddsKey === r.key && (
                  <OddsPanel
                    reward={r}
                    entry={entry}
                    state={state}
                    onPick={(s) => setStatePicks((m) => ({ ...m, [r.key]: s }))}
                  />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted">No drop data recorded for this relic.</p>
      )}

      {showLocations && (
        <div className="mt-3" data-testid={`relic-farm-${entry.id}`}>
          <h3 className="font-display text-xs tracking-wide text-accent">
            Where to find {entry.id}
          </h3>
          {locations === null ? (
            <p className="mt-1 text-sm text-muted">Loading locations…</p>
          ) : locations.length > 0 ? (
            <ol className="mt-1 list-decimal pl-5 text-sm text-muted">
              {locations.map((r, i) => (
                <li key={`${r.place}-${r.rotation ?? ""}-${i}`}>{locationLine(r)}</li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-sm text-muted">
              Not currently dropping from any mission — this relic is vaulted.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
