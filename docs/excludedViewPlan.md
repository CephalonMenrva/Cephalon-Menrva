# Excluded view — "there is no way to check what was previously excluded"

**Status: IMPLEMENTED (2026-12-14)** — featuresToAdd.md item: once an item is
excluded from a checklist it vanishes everywhere with no in-app way to find it
again (only hand-editing `completion-overrides.json`). This adds the missing
review/undo surface: an **Excluded** sidebar view.

Decisions (product owner, 2026-12-14):

- **Name**: "Excluded" — matches the Exclude button in the detail popups.
- **Layout**: card grid + detail popup — reuses `ItemCard` / `ItemDetail` /
  `VirtualGrid` like every other checklist view; in the popup the Exclude
  button becomes **Restore**.
- **Order**: newest first — `overrides.excluded` is append-ordered, so the
  most recent mis-click is at the top, easiest to undo.

## Data layer

- `main/completion/engine.ts`: new pure `buildExcluded(db, inv, overrides)`
  returning the same `ChecklistEntry` rows `buildChecklist` produces, for the
  excluded uniqueNames only. The row construction moves into a shared
  `toEntry()` helper so the two lists can never drift. Excluded names that no
  longer match any DB entry are skipped silently (nothing meaningful to
  render; they cost nothing left in the overrides file).
- One new read channel `completion:get-excluded` + `getCompletionExcluded()`
  on the bridge. **No new mutation**: `setCompletionExclude` is already a
  toggle, so Restore = the same call again; `useCompletion`'s existing
  re-fetch-on-tick refreshes both lists.
- `useCompletion` gains `excluded: ChecklistEntry[]` (fetched in the same
  `Promise.all`; stages stay inventory-fresh like everything else).

## UI

- `shared/views.ts`: `"excluded"` joins `VIEW_NAMES` — `mergeSidebarOrder`
  appends it after existing users' stored orders automatically; the entry is
  reorderable like the others (not in `PINNED_VIEWS`).
- `src/views/ExcludedView.tsx`: heading, count line ("N items hidden from
  your checklists…"), `VirtualGrid` of `ItemCard`s (rings + pin as usual),
  click → modal `ItemDetail` with `variant="excluded"` (Restore button,
  `detail-restore-*` test id; Pin stays — a pinned+excluded item returns to
  the dashboard pinned when restored). Empty state explains where exclusions
  come from. No search/filter/toolbar: the list is user-sized (tens), not
  catalog-sized (800) — YAGNI.
- No crafting-usage badges here: warnings are about consuming the item in
  builds, which is moot while it is hidden.

## Edge cases

- Stale exclusion (item gone from the DB): skipped — invisible, harmless.
- Excluded + pinned: stays out of every checklist (and the dashboard) until
  restored; the pin survives.
- Excluding from the Excluded view itself is not offered — Restore is the
  only action there (re-excluding would be a no-op toggle away).
- Legacy/empty overrides: empty state, no IPC changes needed.

## Tests

- Engine (`tests/main/completionEngine.test.ts`): `buildExcluded` ordering
  (newest first), stale-name skip, empty overrides, stage/pinned passthrough,
  and the pairing invariant (excluded ⇏ in `buildChecklist`).
- Fixtures (`tests/src/completionFixtures.ts`): `installBridge(entries,
  excluded?)` keeps the two lists consistent; `setCompletionExclude` now
  moves the entry between them (true toggle semantics, newest first).
- `useCompletion.test.tsx`: exclude → appears in `excluded`; toggle again →
  back in `entries`.
- New `tests/src/excludedView.test.tsx`: grid renders, count line, Restore
  flow removes the card, empty state.
- `sidebarState.test.ts`: merge appends `"excluded"` for stored orders.

## Stages

1. This plan doc.
2. Data layer: engine + IPC channel + api/preload/service + engine tests.
3. UI: views registry + ExcludedView + ItemDetail variant + useCompletion +
   fixture/test updates.

Out of scope (noted): dashboard "N hidden" hint, a cleanup action for stale
exclusions, hiding the Excluded tab when empty (it is always shown — that is
the discoverability answer).