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

| Command                | What it does                                                            |
| ---------------------- | ----------------------------------------------------------------------- |
| `npm run db:build`     | Merge `warframe-public-export-plus` + `@wfcd/items` → `resources/item-db.json` |
| `npm run db:report`    | Fetch drops.warframestat.us (cached in `.cache/`), print best-farm rows per item |
| `npm run db:fixtures`  | Regenerate the golden test fixtures from the installed data packages     |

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
