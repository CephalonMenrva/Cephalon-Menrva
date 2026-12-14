# UI Plan — M6.5: Grid item browsing

**Status: APPROVED (2026-12-03)** — decisions: runtime icon cache with an opt-in
download-all on first launch (§3.3); M6.5 runs **before** M6.4 (§7).

**Status: SHIPPED (2026-12-03)** — stages 6.5a–6.5e all committed; grid views,
`wfc-icon://` cache, prefetch + Settings UI, first-run prompt, docs and E2E
grid assertions in place.

**Amendment (2026-12-04)** — shipped icon fetch was broken: warframe.market
retired the flat `imageName` slugs this plan assumed (§3.2), so all downloads
404'd. The item DB now stores each item's DE asset path from PEP's `icon`
field, and `main/icons/*` fetches it from `https://browse.wf<asset path>`;
cache filenames are the flattened path. `WFC_ICON_BASE` and the rest of the
plan are unchanged.

## 1. The problem

`v1.png` (our v1): Warframes/Weapons render as **vertical rows** — name, stage badge,
parts text, a text "pin/unpin" button. Scrolling 256 warframes or ~580 weapons is a
wall of text.

`inventory.png` (WFHelper, top-right "My warframes 84/122" panel): items render as a
**compact icon grid** — square artwork tiles, mastery level in the corner, owned/unowned
count pills. Browsing is visual and scannable.

Goal: keep WFHelper's look and feel — item browsing becomes an icon grid with the same
information density, without losing our search/stage-filter/detail-board features.

## 2. How WFHelper does it (reference: `WFHelper-main`)

From `src/views/MasteryView.svelte` + `src/styles/components.css` + `src/lib/windowedGrid.ts`:

- Grid: `repeat(auto-fill, minmax(200px, 1fr))`, `gap: 0.75rem` (their in-game overlay
  tightens to `minmax(68px, …)`). Auto-fill = responsive columns for free.
- Card: image wrap (`height: 120px`, dark `color-mix` background, `object-fit: contain`)
  - body (name 600 display font, ellipsized; type line small/muted).
- Status cues on the tile: mastery **rank bar** along the card bottom, a **status dot**
  (success/warning/danger), mastered → `border-success/25`, progress →
  `border-warning/25`, missing → `opacity-60`, **pin button** overlaid top-right
  (hidden until hover), level/part-count numbers bottom-right.
- Virtualization: `windowedGrid` renders a slice and pads with `col-span-full`
  top/bottom **spacer rows** — windowing math on rows, not items.
- Filter bar carries **counts** ("Owned: 84 / Unowned: 38").

## 3. Target design for Cephalon Menrva

Keep the existing shell (title bar, sidebar, status bar) and the existing toolbar +
ItemDetail/Farm board. Change only the item list itself.

### 3.1 Checklist card (new `src/app/ItemCard.tsx`)

One card per `ChecklistEntry`:

```
┌───────────────────────────┐
│  [item icon, 96px tall]  ★│   ★ pin button (idle = dim, pinned = accent; hover reveals)
│                    24     │   level number bottom-right (built & not mastered),
│                           │   or "1/3" parts count for multi-part partials
├───────────────────────────┤
│ Mag                         name (font-display 600, truncate)
│ Warframe · Mastered         type + stage text (small, muted)
│ ▓▓▓▓▓▓▓▓▓▓░░░░             rank bar (level/30) — mastered = full/success tone
└───────────────────────────┘
```

- Card border: mastered → `border-accent`, partial → half-tone, missing → `opacity-60`
  (mirrors WFHelper). Selected card gets the selected background we already use.
- Stage badge (`StageBadge.tsx`) stays, moved into the body line.
- Card is one `<button role>` wrapper → opens ItemDetail exactly like today.
  Pin is a nested button with `stopPropagation`, like WFHelper.
- **Test IDs preserved**: `warframes-<uniqueName>`, `select-<uniqueName>`,
  `pin-<uniqueName>` move into the card so the existing view tests keep asserting.

### 3.2 Grid + windowing (new `src/app/VirtualGrid.tsx` + pure `src/app/gridModel.ts`)

- CSS: `grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 0.75rem` —
  new tokens/section in `src/styles/tokens.css` (theme-aware, contrast-safe).
- Warframes (256) render un-windowed — fine at ~256 tiles. Weapons (~580) keep
  windowing, **grid-aware**: `gridModel.ts` exports pure functions
  `columnCount(width, minCol, gap)` and `windowFor(scrollTop, height, cardH, cols, n, overscan)`
  returning `{ start, end, topRows, totalRows }` — the spacer-row trick from
  `windowedGrid.ts`. Pure math → deterministic unit tests, same rationale as
  `VirtualList.tsx`.
- `VirtualGrid.tsx` glue: scroll math like VirtualList + one `ResizeObserver` on the
  container to measure width (jsdom tests pass `width` as a prop; the RO wiring is the
  only glue). Fixed `height` prop pattern (weapons currently uses 560px).
- `VirtualList.tsx` stays for anything still row-based (RelicsView unaffected in M6.5).

### 3.3 Icons (the piece that makes it feel like WFHelper)

`resources/item-db.json` already carries a WFM icon slug per entry
(`icon: "AcceltraPrime.png"` — 704/704 entries, via `@wfcd/items` `imageName` in
`main/data/itemDb/merge.ts`). Missing today: `ChecklistEntry` has no `icon` field, and
nothing can load the images (CSP is `img-src 'self' data:`).

**Approved approach: runtime icon cache in userData, with an opt-in "download all"
prompt on first launch.**

- **Cache service** `main/icons/iconCache.ts` (pure, DI: fs + fetch + clock) +
  `main/icons/protocol.ts` (thin v8-ignored glue):
  - `protocol.handle("wfc-icon", …)` serves `wfc-icon://<slug>` from
    `%USERDATA%/wfc/icons/<slug>`; on miss it fetches
    `https://warframe.market/static/assets/<slug>` (override: `WFC_ICON_BASE` env —
    WFHelper notes WFM gates `/static/assets` behind Cloudflare), writes the file,
    and serves it. Failures are negatively cached in-memory so one scroll doesn't
    hammer a blocked CDN.
  - Slug validation (`^[\w.-]+\.png$`) before any path use — no traversal.
- **Lazy path**: each `<img src="wfc-icon://…">` on screen fetches through the same
  handler — browsing warms the cache naturally, works on 56k or offline (fallback).
- **Download-all**: `main/icons/prefetch.ts` walks the distinct slugs in item-db.json
  with a concurrency limit and broadcasts progress over a new IPC channel; Settings
  gets an "Item icons: download all / clear cache" section, and the Dashboard shows a
  one-shot dismissible prompt on first launch (dismissal persisted in `AppSettings`).
- `main/completion` + `shared/api.ts`: add `icon: string | null` to `ChecklistEntry`
  (1-line passthrough from the DB entry in the engine).
- CSP (`index.html`): `img-src 'self' data: wfc-icon:` — custom scheme only, still no
  remote origins.
- **Fallback**: no icon (offline, fetch blocked, prompt declined) → letter tile
  (first 1–2 chars, display font). The grid must look right with zero icons — this is
  also what tests/E2E run against, so no network in CI.
- Disk: ~700 PNGs ≈ 20–40 MB in userData (not in the installer). "Clear cache" keeps
  it reversible.

### 3.4 Detail rail + toolbar polish

- ≥1280px content width: two-column layout — grid on the left, `ItemDetail` pinned as a
  right rail (`grid-cols-[minmax(0,1fr)_360px]`, rail `sticky top-0`). Narrower: detail
  renders under the grid like today. Farm board behavior unchanged.
- Toolbar (`ChecklistToolbar.tsx`): stage chips gain live counts —
  `All 256 · Missing 148 · Partial 21 · Built 11 · Mastered 76` — computed in
  `checklistFilters.ts` (pure, tested), mirroring WFHelper's count pills.
- Header line already shows `76/256 mastered`; keep.
- Dashboard, Relics, Settings, overlay: **unchanged in M6.5** (Relics stays tabular —
  relic rows are data tables, not item tiles).

### 3.5 Detail popups + ⓘ farm locations (post-6.5, user request)

- Replaces the 3.4 rail: clicking a Warframes/Weapons card opens a **centered modal**
  (`src/app/Modal.tsx`: backdrop `…-backdrop`, Esc close, click-inside ignored).
  `ItemDetail` is the modal content; farm rows no longer render by default —
  the whole item and each unowned part get an ⓘ button (`farm-info-*`) that
  expands/collapses that target's top-3 drop rows (`farm-<name>`) in place.
- Relic rows are clickable too (`RelicRow onSelect`): `RelicDetail` popup shows owned
  states, the full needed-reward list (rarity + Intact odds) and an ⓘ that lazily calls
  `getDropSources("<Tier> <table> Relic")` — the existing drop-row index already keys
  relic rows, so no new channel/data. Vaulted tables (0 rows) get a "vaulted" note.
- Tests: `modal.test.tsx` (backdrop/Esc/stop-propagation/listener cleanup),
  relic popup + ⓘ tests in `relicsView.test.tsx`, updated warframes/weapons view
  tests, E2E popup flow incl. `relic-farm-Lith L8`.

### 3.6 Relic tile grid (post-6.5, user request)

- Relics view switched from `VirtualList`+`RelicRow` to `VirtualGrid`+`RelicTile`
  (same 168px/190px card metrics as items). No relic store art in the DB, so tile
  art is the table id in the tier color + tier name; corner badge = still-needed
  count; footer = owned counters + clamped needed names. Test IDs preserved
  (`relic-<id>`, `relic-own-<id>`, `relic-helps-<id>`); new `relics-grid`,
  `relic-tile-<id>`, `relic-needed-<id>`. Shared tier colors + counter live in
  `relicTiers.ts` (view header, overlay rows, tiles). Overlay keeps `RelicRow`
  (its `onSelect` support dropped — unused once the view switched).

### 3.7 Full-height grids (ultrawide fix)

- `height={560}` on the three grids was the only thing that capped the layout:
  columns already grew without limit (`auto-fill, minmax(168px,1fr)`), but the
  grid stayed a fixed 560px band with dead space under it on big monitors.
- `VirtualGrid` now takes `height` as an optional test-only prop; production
  omits it, the root renders `absolute inset-0` inside a `relative flex-1
min-h-0` wrapper, and the existing ResizeObserver measures BOTH width and
  height for the windowing math. jsdom/pre-measure fallback:
  `GRID_FALLBACK_HEIGHT = 560` keeps view tests and the first frame unchanged.

## 4. Stages (each: tests green, coverage gates, lint/format, commit, report)

| Stage    | Scope                                                                   | Key files                                                                                                                                                                                         | Tests                                                                                                                                                                   |
| -------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **6.5a** | Icon slug into the data path + pure grid logic                          | `main/completion/**` (+`icon`), `shared/api.ts`, `src/app/gridModel.ts`                                                                                                                           | completionEngine tests updated; `gridModel.test.ts` (100% on new pure module)                                                                                           |
| **6.5b** | Card + grid components                                                  | `src/app/ItemCard.tsx`, `src/app/VirtualGrid.tsx`, `src/styles/tokens.css` (grid tokens)                                                                                                          | `itemCard.test.tsx`, `virtualGrid.test.tsx` (windowing + spacers + pin/select IDs)                                                                                      |
| **6.5c** | View switch: Warframes + Weapons to grid, detail rail, toolbar counts   | `src/views/WarframesView.tsx`, `WeaponsView.tsx`, `ChecklistToolbar.tsx`, `checklistFilters.ts`                                                                                                   | existing `warframesView/weaponsView.test.tsx` extended (grid container test IDs, rail layout); new filter-count assertions                                              |
| **6.5d** | Icon cache runtime (protocol + prefetch), Settings UI, first-run prompt | `main/icons/iconCache.ts`, `main/icons/protocol.ts`, `main/icons/prefetch.ts`, `shared/api.ts` (icon IPC/progress), `index.html` CSP, `SettingsView`, Dashboard prompt                            | `iconCache.test.ts` (DI: hit/miss/negative-cache/prefetch progress, 100% on pure module); Settings/Dashboard prompt tests; E2E grid tiles (letter fallback, no network) |
| **6.5e** | Docs + manual plan + CHANGELOG                                          | README ("Icon cache" + grid section), `manualTestPlan.md` §8 (GR-1…GR-12: grid browse, pin hover, download-all + clear cache, icon fallback offline, rail layout at widths, 580-item scroll perf) | format:check on docs                                                                                                                                                    |

## 5. Test/coverage strategy

- New `main/**` code (engine `icon` passthrough, `main/icons/iconCache.ts`,
  `main/icons/prefetch.ts`) keeps **100% line/branch/func** — pure modules with
  injected fs/fetch/clock; only `main/icons/protocol.ts` (Electron `protocol.handle`)
  is v8-ignored glue, same pattern as the overlay window glue.
- New `src/app` pure modules covered to the existing 95% floor; ResizeObserver glue
  mocked via width-prop (same determinism argument as `VirtualList`).
- Existing suite (280 tests): only `warframesView/weaponsView/completionEngine` touch
  points expected to change; ID preservation minimizes churn. CI regression gates stay.

## 6. Risks

- **R1 — WFM blocks runtime icon fetches** (Cloudflare) → letter-tile fallback keeps the
  app correct; `WFC_ICON_BASE` mirror override documented; negative cache prevents
  hammering.
- **R2 — custom-scheme CSP** → `img-src 'self' data: wfc-icon:` verified in E2E; no
  remote origin ever enters the CSP.
- **R3 — userData disk use** (+20–40 MB when warmed) → bounded, and "clear cache" in
  Settings removes it.
- **R4 — scroll perf at ~580 cards** → windowed via 6.5b grid math; E2E + manual
  GR case cover it.

## 7. Milestone ordering (decided)

**M6.5 runs before M6.4 (code signing + auto-update)** — user-facing fix first, and
the packaging work in 6.4 benefits from a settled UI. SPEC §9 backlog order after
this milestone: 6.5 → 6.4.
