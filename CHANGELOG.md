# Changelog

All notable changes to WFCompletionist are documented here.
This project follows [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-03

First shippable release (SPEC milestone M5).

### Added

- Completion checklist for all Warframes, weapons, and gear
  (`Missing → Parts → Unmastered → Mastered`), with per-item pins and
  exclusions.
- Dashboard: headline completion %, per-category progress bars, next-easiest
  targets, pinned-target list.
- Item detail with per-part ownership and ranked "where to farm" locations
  (relic tier / rotation / drop chance) from bundled drop data
  (33,853 drop rows, 704-item database).
- Inventory acquisition: memory-scan + `inventory.php` (ToS consent gate,
  revocable, hot-fixable scan patterns), manual JSON import, AlecaFrame
  `lastData.dat` import, and snapshot export (re-importable).
- Auto-refresh (off/5/10/30/60 min, 5-min floor), 5 WFHelper-style themes,
  resizable/collapsible sidebar.
- Quality: 100% unit-test coverage on core modules, React component tests,
  Playwright E2E boot test, packaged-artifact smoke test.

### Packaging

- Windows: portable `.exe` + NSIS installer (unsigned).
- Linux: AppImage (requires `libfuse2` on Ubuntu 24.04; otherwise run with
  `--appimage-extract-and-run`).

## [0.0.1] - 2026-12-02

Scaffold: Electron 41 + React 18 + TypeScript, WFHelper visual skin,
data pipeline (`@wfcd/items` + PEP + drops.warframestat.us), test rails.
