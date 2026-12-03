# WFCompletionist

Desktop app that tracks your Warframe **100% completion** — every Warframe,
Prime variant and weapon — and tells you the best place to farm each part
you're missing.

- Windows / Linux, Electron + React + TypeScript
- Your inventory comes from the official Warframe API (memory-scan of the
  game's auth string, senpai-style), manual JSON import, or an AlecaFrame
  `lastData.dat` file
- Mastery backbone: an item is "mastered" at level 30 (from `ItemLevels[]`)
- All saves are local JSON files; nothing is uploaded

## Development quickstart

```bash
npm ci
npm run dev        # renderer on :5173 + Electron window (auto-reloads)
```

Manual test run (no game required):

```bash
npm run dev        # app opens with the shell (titlebar/sidebar/statusbar)
npm run smoke      # headless Electron boot check, prints "shell mounted: true"
```

## Data pipeline

Item + drop data are built from pinned open datasets at dev time (no
bundled game-data redistribution issues — see SPEC.md §4):

| Command               | What it does                                                                     |
| --------------------- | -------------------------------------------------------------------------------- |
| `npm run db:build`    | Merge `warframe-public-export-plus` + `@wfcd/items` → `resources/item-db.json`   |
| `npm run db:report`   | Fetch drops.warframestat.us (cached in `.cache/`), print best-farm rows per item |
| `npm run db:fixtures` | Regenerate the golden test fixtures from the installed data packages             |

`db:report` output looks like:

```
Ash Prime Chassis   → Axi B1 (Intact) (relic, Axi, 25.33%)  |  …
```

## Quality gates

```bash
npm run lint
npm run typecheck        # renderer + electron tsconfigs
npm run check:colors     # no raw hex outside token files
npm run test             # vitest (+ RTL/jsdom where marked)
npm run test:coverage    # v8 coverage; core logic must stay 100% line+branch
```

Coverage thresholds live in `vitest.config.ts`; CI fails on any regression.

## Inventory acquisition

Three paths (see SPEC §4), all feeding the same normalized snapshot:

1. **Memory scan + `inventory.php`** — Settings → “Refresh from game”. The
   app finds `Warframe.x64.exe`, extracts the session auth string
   (`?accountId=…&nonce=…`) from memory, then fetches your inventory from
   WFCompanion-style endpoints (primary `api.warframe.com`, fallback
   `mobile.warframe.com`). The first click shows a **ToS consent gate**;
   nothing touches the game process until you accept. Consent is revocable
   in Settings. Auto-refresh (Off/5/10/30/60 min, hard 5-min floor) uses the
   same path and caches the auth string for the lifetime of the game process.
   If DE changes the memory layout, edit `resources/scan-profiles.json`
   (pattern + offsets) — no rebuild needed.
2. **Manual JSON import** — a saved `inventory.json` (senpai format).
3. **AlecaFrame import** — a `lastData.dat` file, decrypted locally.

### Manual scan smoke test (FFI layer is `/* v8 ignore */`-excluded)

The koffi/platform code under `main/scan/platform/**` cannot be unit-tested;
verify it by hand:

1. Start Warframe and stay in the relay.
2. `npm run dev`, open Settings → Inventory → **Refresh from game** → accept
   the consent gate.
3. Expected: status line shows “N items, updated …” and the status bar shows
   `inventory: N items`. Click again — it should succeed instantly using the
   cached auth string (no second memory pass).
4. Close the game, click Refresh again — expect the error
   “Warframe is not running” (not a crash).
5. Linux: run under the same privileges as the game (Proton); if the scan
   finds nothing, check `ptrace_scope` (`sudo sysctl kernel.yama.ptrace_scope=0`).

## Completion checklist (M4)

The Dashboard, Warframes and Weapons views track every craftable item through
`Missing → Parts → Unmastered → Mastered` (level 30 = mastered). Prime/Dex
variants are separate rows; Zaw components are excluded from the checklist.
Pins and exclusions persist in `completion-overrides.json` next to the saves.

### Manual acceptance walkthrough

1. Get an inventory in without the game: Settings → Inventory → **Import JSON**
   and pick any fixture, e.g. `tests/fixtures/inventory/inventory-sample.json`
   (or use a real export).
2. Dashboard: headline percentage, per-category bars, “Next easiest targets”
   and “Pinned targets” should all be populated.
3. Warframes: search **“Ash Prime”** → open the row. The detail panel lists
   its three parts with ✔/✘ and, for every missing part, a “Where to farm”
   list ranked from the bundled drop data (relic tier / rotation / chance).
4. Pin the item (★ appears, it also shows on the Dashboard); Exclude it and
   the row disappears — reopen Settings or toggle from the overrides file to
   bring it back.
5. Weapons: the list is virtualized; scrolling a ~600-row checklist stays
   smooth.

## Packaging

```bash
npm run dist:win     # portable .exe + NSIS installer (unsigned v1)
npm run dist:linux   # AppImage
```

Artifacts land in `release/`.

## Notes

- UI prefs (theme, sidebar) persist in `localStorage`; app data (inventory
  snapshots, completion state) is JSON in Electron `userData` with atomic
  writes and corrupt-file quarantine.
- The memory-scan inventory path shows a ToS consent gate before reading
  anything from the game process.
