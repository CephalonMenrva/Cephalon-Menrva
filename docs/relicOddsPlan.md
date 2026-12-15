# Relic Odds Plan — M6.1d: "Pigeon-hole" relic math

**Status: SHIPPED (2026-12-14)** — R-1 data (schema 2, per-state chances),
R-2 math (`shared/relicMath.ts`), R-3 UI (RelicDetail odds panel) and R-4
polish (db-report sanity flags, docs, manual-test items) all landed the same
day. Decisions (product owner): **solo-only** math
(relics the player owns/cracks), lives in the **RelicDetail popup**, **full
per-state** refinement modeling (we already ship all four state tables).

Feature request (`featuresToAdd.md`): *"suggested amount of relics to get to
statistically get the item (use pigeon hole theory)"* → in RelicDetail, next to
each "still needed" reward, show how many cracks it takes to *statistically*
land that reward, and what owned relics are worth.

## 1. Mechanics (verified 2026-12-14)

Sources: official DE drop tables via wiki.warframe.com (`Void Relic`,
`Void Relic/Math`) cross-checked against our own `resources/drop-rows.json`.

- Each crack rolls **exactly one** reward from the table, weighted by chance.
  Rolls are **independent** — there is **no pity/rotation system** (the wiki
  math page states this as an explicit assumption; community data agrees).
  So there is no true pigeonhole guarantee — the honest model is the
  **geometric distribution**: confidence, not certitude.
- **Refinement changes the odds per state** (not the number of rewards):

  | State        | Common ×3 | Uncommon ×2 | Rare ×1 |
  |--------------|-----------|-------------|---------|
  | Intact       | 25.33%    | 11%         | 2%      |
  | Exceptional  | 23.33%    | 13%         | 4%      |
  | Flawless     | 20%       | 17%         | 6%      |
  | Radiant      | 16.67%    | 20%         | 10%     |

  `drop-rows.json` carries all four states (~5,034 rows each); every standard
  table follows the pattern exactly. `relicData.ts` currently **discards** the
  refined rows (Intact-only canonical) — that's the data change in §3.
- Data quirks found:
  - **Meso D1** has 5 rewards — one common row is missing in *every* state
    (db:report sums: Intact 74.66, Exceptional 76.66, Flawless 80.00, Radiant
    83.34 — each gap is exactly that state's common multiplier). DE always
    rolls *something* (wiki: rounding never leaves a gap), so: **normalize by
    the table sum** for math; keep raw values for display.
  - **Requiem ETERNA** is Intact-only, 8×9.5% "Rare" requiem relays (sums to
    76%). Per-state modeling makes it fall out naturally: the state selector
    only offers states present in the data.
  - A `Requiem null` relicName row exists in drop-rows; `buildRelicTables`
    already skips null names — unchanged.

## 2. The math (solo)

With per-crack success probability `p` (normalized, for one specific reward in
one specific state):

- `confidenceForRuns(p, n) = 1 − (1−p)ⁿ` — forward: "I crack n of these →
  chance I've seen the item at least once."
- `runsForConfidence(p, c) = ⌈ln(1−c) / ln(1−p)⌉` — reverse: the headline
  number ("relics needed for c confidence"). Ladder: 50% (median), 90%, 95%, 99%.
- `expectedRuns(p) = 1/p` — average cracks to first copy.

**Validation anchors** (tests must reproduce):

- Solo Intact rare (p=0.02): E=50, median=35, N₉₀=114, N₉₅=149, N₉₉=228.
- Solo Radiant rare (p=0.10): E=10, median=7, N₉₀=22, N₉₅=29, N₉₉=44.
- Wiki squad check — 4-player Intact team, p_team=1−0.98⁴=0.0776:
  E=12.9 ✓, N₉₀=28.5 ✓ (wiki `Void Relic/Math` §4). We only ship the solo
  path, but this anchors the formulas against a published table.

## 3. Data layer (`main/data/relicData.ts`, schema 1 → 2)

- `RelicReward` gains `chances: Partial<Record<RelicState, number>>` —
  per-state raw chances parsed from the `(Intact)/(Exceptional)/(Flawless)/
  (Radiant)` rows. Keep `chance` (= Intact) for display compat.
- `buildRelicTables` currently filters `place.endsWith("(Intact)")`; change to
  bucket rows by state into the same table record. Reward identity stays the
  join `key`; states with no rows for a table simply omit that key (ETERNA).
- `resources/relics.json` regenerated via `npm run db:build` → **separate
  data-refresh commit** (same pattern as the PEP 0.6.14 refresh).
- Optional sanity check (stage R-4): `scripts/db-report.ts` (or the relic
  build) flags tables whose per-state sum deviates >1% from 100 (Meso D1) and
  tables missing states — feeds the report-upstream list.

## 4. Math module (`shared/relicMath.ts`)

Pure functions, no imports, renderer-safe (overlay may reuse later):

```ts
confidenceForRuns(p: number, n: number): number
runsForConfidence(p: number, c: number): number   // 0 when p <= 0; Infinity-safe
expectedRuns(p: number): number                    // Infinity when p <= 0
normalizeChance(chance: number, tableSum: number): number
```

Guards: `p ≤ 0` → no success ever (confidence 0 / runs Infinity); `p ≥ 1` →
instant. `n < 0` → 0. Percent inputs are converted at the call site, never
inside (module works in fractions).

## 5. UI (`src/app/RelicDetail.tsx`)

In the "Still needed from this relic" list, each reward row gains an
expandable **odds panel** (toggle button, `⚗`/`?`-style, consistent with the
existing ⓘ pattern):

- **State selector**: Intact / Exceptional / Flawless / Radiant — only states
  present in `chances` (ETERNA → Intact only). Default: **best state owned**
  (Radiant > Flawless > Exceptional > Intact), else Intact. Owned counts per
  state shown inline (already computed in `own.states`).
- **Forward line** (uses owned count of the selected state):
  "You own 3 Radiant → 27.1% chance at least one has it."
- **Reverse ladder** (the "statistical guarantee"): average / median / N₉₀ /
  N₉₅ / N₉₉ for the selected state, each with the raw % shown
  ("2% per Radiant… Intact: avg 50 runs · 90% within 114").
- **Collapsed summary** on the reward row itself (replaces the bare
  "2% (Intact)" tag): e.g. *"≈50 runs · 90% ≤114 (Intact)"* — scannable
  without expanding.

All computation is **renderer-side**: `RelicView` already carries ownership +
needed rewards; per-state chances ride along on `RelicReward`. **No new IPC
channels, no main-process logic changes** beyond the data build.

## 6. Edge cases

- Table sums ≠ 100 (Meso D1): normalize per state; display raw.
- Missing states (ETERNA): selector offers only present states.
- `chance: null` on a reward (schema allows it): row shows no odds panel.
- p ≤ 0 after normalization: panel says "never drops from this relic" (data bug
  guard; shouldn't happen).
- Very small p → large N₉₉: format with thousands separators; no cap needed
  (worst realistic case ~ a few thousand).
- Rewards with the same `key` deduped at build (existing behavior, unchanged).

## 7. Tests

- `tests/shared/relicMath.test.ts`: closed-form anchors from §2 (incl. the
  wiki squad anchor via p_team), guards (p=0, p=1, negative n), monotonicity
  spot checks, normalization.
- `tests/main/relicData.test.ts` (extend): per-state extraction, ETERNA
  Intact-only, Meso D1 five-reward table, schema=2.
- RelicDetail component tests: panel toggles, state selector defaults to best
  owned, summary line text, ETERNA single-state case.
- Coverage floor is 92% on main/shared/src subsets — new code ships tested.

## 8. Stages

- **R-1** data: relicData per-state chances + schema 2 + `db:build` +
  resources commit.
- **R-2** math: `shared/relicMath.ts` + unit tests.
- **R-3** UI: RelicDetail odds panel + component tests.
- **R-4** polish: sanity flags in db-report, website relics docs page, manual
  test checklist item (Manual Test 03), `featuresToAdd.md` tick-off.

## 9. Out of scope (future)

- Squad/share-run math (teammate rolls you can pick up) — the wiki has the
  full binomial treatment if we ever want a "squad mode".
- Dedicated Relic Planner view (item → best relic you own across tables;
  Forma alone sits in 414 tables, so this needs its own UX).
- Grid tile badges ("~50 runs to target") and overlay integration.
- Void Traces cost comparison (refine vs. crack what you have).