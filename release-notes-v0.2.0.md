# WFCompletionist v0.2.0

Release notes body for the GitHub release (copy-paste ready).
Upload these files to the release and keep their names — the auto-updater
finds them through `latest.yml` / `latest-linux.yml`:

- `WFCompletionist Setup 0.2.0.exe` + `latest.yml` (Windows, auto-updates)
- `WFCompletionist-0.2.0.AppImage` + `latest-linux.yml` (Linux, auto-updates)
- `WFCompletionist Portable 0.2.0.exe` (Windows, no auto-update)

---

The "100% mastery tracker" release: browse your collection the way WFHelper
does, track every relic, and get an in-game picker helper.

## What's new

- **Icon grid browsing** — Warframes and Weapons now show as WFHelper-style
  tiles: art icon, mastery rank bar, stage badge, and an owned-parts /
  level corner stat. The grid is virtualized, so the ~580-item weapons
  catalog scrolls smoothly. On wide windows the item detail docks as a
  right rail instead of a full-page swap.
- **Item icons, cached on your PC** — icons download from warframe.market
  on demand and are kept in a local cache; Settings → Item icons has
  _Download all icons_ (one batched pass with progress) and _Clear cache_.
  Offline browsing keeps working with letter-tile fallbacks.
- **Relic tracking view** — every relic table with drop data (~800),
  tier-colored, joined to your owned counts, with a "still needed rewards"
  list per relic filtered against items you haven't mastered.
- **Relic-picker overlay** — when the in-game relic picker opens, a small
  always-on-top helper window appears listing only the relics that can
  still drop something you need for that mission's tier. Never steals
  focus, auto-hides after 2 minutes, opt-in in Settings (same ToS consent
  gate as inventory scanning).
- **Login auto-refresh** — the app notices game logins (EE.log watcher)
  and refreshes your inventory right away, deduped and consent-gated.
- **Auto-update** — installed builds (NSIS setup, AppImage) check GitHub
  Releases shortly after startup. Settings → Updates shows the state;
  you always press Download and choose when to restart. Nothing ever
  downloads silently.

## Downloads

| File                                 | Use                                                           |
| ------------------------------------ | ------------------------------------------------------------- |
| `WFCompletionist Setup 0.2.0.exe`    | Windows installer (recommended — gets auto-updates)           |
| `WFCompletionist Portable 0.2.0.exe` | Windows portable, no install; no auto-update                  |
| `WFCompletionist-0.2.0.AppImage`     | Linux (needs `libfuse2`, or run `--appimage-extract-and-run`) |

## Heads-up

- Builds are **unsigned** for now: Windows SmartScreen will show
  "unknown publisher" on first run (More info → Run anyway). Linux/macOS
  equivalents apply. Signing is planned — see `docs/signingPlan.md`.
- Reading your inventory from the running game is behind an explicit
  consent screen and can be revoked at any time; manual JSON import and
  AlecaFrame import work without it.

## Quality

354 unit tests with 100% coverage on all core/main-process modules, React
component tests, Playwright E2E (grid, overlay, updates), packaged-build
smoke tests on Windows + Linux.

Full log: [CHANGELOG.md](CHANGELOG.md).
