# Cephalon Menrva v0.3.0

Release notes body for the GitHub release (copy-paste ready).
Upload these files to the release and keep their names — the auto-updater
finds them through `latest.yml` / `latest-linux.yml`:

- `Cephalon Menrva-0.3.0-Setup.exe` + `latest.yml` (Windows, auto-updates)
- `Cephalon Menrva-0.3.0.AppImage` + `latest-linux.yml` (Linux, auto-updates)
- `Cephalon Menrva-0.3.0-Portable.exe` (Windows, no auto-update)

---

The **Cephalon Menrva** release: the project's final name, plus the polish
pass that turned the checklist into a browsable collection tracker.

## What's new

- **Renamed to Cephalon Menrva** — new window titles, installers and app
  IDs. On first launch your inventory, settings and icon cache are copied
  over from the old `wfcompletionist` data folder automatically; nothing
  is deleted. (The GitHub repo/publish config still uses the old names
  until the repository moves.)
- **Weapon categories** — the Weapons nav splits into Primary / Secondary /
  Melee / Archwing / Companion / Modular / RailJack (unfolded by default,
  and the open/closed choice persists), and the item DB grew
  to **761 items** (Archwing suits + arch-weapons and companion weapons
  are now tracked).
- **Item status rings** — green / yellow / red rings show mastered /
  in-progress / missing-blueprint at a glance, with a color-blind palette
  option and DE's completion icon as a non-color cue.
- **Detail popups** — clicking a card opens a popup with per-part ⓘ farm
  locations (mission, rotation, chance, relic) right inside it; relic
  popups gained drop-mission lookups too.
- **Crafting-ingredient warnings** — weapons other weapons consume
  (Cernos → Mutalist Cernos, Bolto ×2 → Akbolto, …) get a **!** badge
  until their consumers are mastered; checked against the wiki on app
  open with a bundled offline fallback (54/54 pairs verified identical).
- **Relics as a tile grid** + **dashboard progress bars**; pinned targets
  now appear as full item cards right under the dashboard headline —
  click one to open its detail popup, ★ to unpin. Grids fill
  ultrawide/tall windows.
- **New About section** (Settings) — version, WFHelper attribution, the
  Digital Extremes disclaimer, and the MIT + SIL OFL license texts.
- **Fixed: icon downloads** — 0.2.0's warframe.market asset slugs were
  retired (694 failed fetches); icons now come from browse.wf via each
  item's DE asset path.

## Downloads

| File                                 | Use                                                           |
| ------------------------------------ | ------------------------------------------------------------- |
| `Cephalon Menrva-0.3.0-Setup.exe`    | Windows installer (recommended — gets auto-updates)           |
| `Cephalon Menrva-0.3.0-Portable.exe` | Windows portable, no install; no auto-update                  |
| `Cephalon Menrva-0.3.0.AppImage`     | Linux (needs `libfuse2`, or run `--appimage-extract-and-run`) |

## Heads-up

- Builds are still **unsigned**: Windows SmartScreen will show
  "unknown publisher" on first run (More info → Run anyway). Signing is
  planned — see `docs/signingPlan.md`.
- The auto-update feed still points at the old GitHub repo names; update
  `build.publish` in `package.json` before relying on in-app updates.

## Quality

431 unit/component tests with 100% coverage on all core/main-process
modules, Playwright E2E (boot, grid, overlay, crafting warnings),
packaged-build smoke tests on Windows + Linux.

Full log: [CHANGELOG.md](CHANGELOG.md).
