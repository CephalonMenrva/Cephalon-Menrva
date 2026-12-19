# Cephalon Menrva

Unofficial Warframe companion app for Windows and Linux. It reads your
inventory, tracks your **100% completion** across every Warframe, Prime
variant and weapon, ranks the best places to farm each part you're missing,
and pops up what your relics can still yield the moment the in-game relic
picker opens.

> **Note:** This app does not yet include items from DE's new **Tau
> update** — the bundled database still reflects the pre-Tau item list.
> An update adding the new content is planned.

![Dashboard: headline completion %, per-category progress and pinned items](docs/assets/screenshots/dashboard.png)

![Warframes tile grid with completion status rings, search and stage filters](docs/assets/screenshots/Warframes.png)

## Features

In the app:

- Completion checklist: every craftable item (768 of them) moves through
  `Missing → Parts → Unmastered → Mastered` — level 30 counts as mastered.
  Prime and Dex variants are their own rows.
- Dashboard: headline percentage, per-category progress, prime rollup and
  your pinned items.
- Farm locations: open any item and every missing part gets a "Where to
  farm" list ranked from bundled drop data — relic, rotation and drop chance
  included.
- Blueprint requires: the item's own blueprint plus every component and
  resource, as an icon grid with needed-vs-owned counts.
- Parts browser: every blueprint part **and crafting material** in one grid,
  with ✔/✘ owned marks and the items that consume each one — the "which
  weapons need this blueprint?" / "what needs this resource?" lookup.
- Relics: ~800 relic tables with the in-game art of your best-owned copy,
  the prime parts each one still needs from your account, and the missions
  it drops in.
- Crafting-ingredient warnings: weapons other weapons eat as building
  materials (Cernos feeds Mutalist Cernos, and ~50 more pairs) get a **!**
  badge until those consumers are mastered.
- Tile-grid browsing: search, stage filters and prime/non-prime chips over
  Warframes and Weapons (weapons split into Primary, Secondary, Melee,
  Archwing, Companion, Modular and RailJack), with a status ring telling you
  at a glance what's one step from done.
- Pin what you're working on to the dashboard; exclude items you don't track.
- Five WFHelper-style themes and a color-blind palette option.

While you play:

- Relic helper overlay: when the in-game relic picker opens, a small
  always-on-top window lists what those relics can still yield for your
  account. It never steals focus and isn't in the taskbar.
- Instant inventory refresh: the moment the game logs in, your snapshot
  updates — no waiting for the auto-refresh timer.

> **The memory scan is opt-in.** Reading the game's process memory needs an
> explicit consent you grant in Settings, and it is revocable at any time.
> See [Terms of service](#terms-of-service) for what that means.

## Install

Download the latest `Cephalon Menrva-<version>-Setup.exe` from
[Releases](https://github.com/CephalonMenrva/Cephalon-Menrva/releases) and
run it. A portable `Cephalon Menrva-<version>-Portable.exe` is on the same
page if you'd rather not install.

Windows SmartScreen may warn you the first time because the builds are not
code-signed: click "More info", then "Run anyway".

### Linux

Download `Cephalon Menrva-<version>.AppImage` from
[Releases](https://github.com/CephalonMenrva/Cephalon-Menrva/releases), make
it executable and run it:

```
chmod +x "Cephalon Menrva-"*.AppImage
./"Cephalon Menrva-"*.AppImage
```

Good to know:

- **The memory scan needs ptrace permission.** On Ubuntu and friends, allow
  it until the next reboot with `sudo sysctl kernel.yama.ptrace_scope=0`, or
  keep it with
  `echo 'kernel.yama.ptrace_scope = 0' | sudo tee /etc/sysctl.d/99-ptrace.conf`
  followed by `sudo sysctl --system`. This lets any program you run read the
  memory of your other programs. If you would rather not allow that, use the
  JSON or AlecaFrame import instead.
- **Run the app under the same privileges as the game** (typically your Steam
  Proton user — do not run it as root if the game is not root).
- **AppImage on Ubuntu 24.04 or newer:** install `libfuse2t64`
  (`sudo apt install libfuse2t64`) or start the AppImage with
  `--appimage-extract-and-run`.
- **Heroic, Lutris and Bottles installs:** the EE.log watcher looks in the
  standard Steam Proton prefix. Point `WFC_EE_LOG` at your prefix's `EE.log`
  before launching the app if yours lives elsewhere.

### Inventory data

The game has no local inventory API, so you have three sources, plus the
option to start without one:

- **Refresh from game** (Settings → Inventory): the app finds
  `Warframe.x64.exe`, reads the session auth string from memory, and fetches
  your inventory from Warframe's own endpoints. The first click shows a
  **ToS consent gate**; nothing touches the game process until you accept.
  Auto-refresh (off / 5 / 10 / 30 / 60 minutes) and the login watcher use
  the same path.
- **JSON import**: open an `inventory.json` you already have (senpai format),
  or a snapshot exported by this app.
- **AlecaFrame import**: decrypts AlecaFrame's local `lastData.dat` cache.

You can also continue without an inventory. The checklist, relic tables and
drop data all work — you just get no ownership counts. Connect a source later
in Settings; everything updates in place.

## Privacy

Inventory snapshots, completion state, pins and exclusions stay on your PC as
local JSON files. The app talks to the network only for: your inventory from
Warframe's endpoints (only after consent, only when you refresh), item icons
from browse.wf with DE's content CDN as a fallback (one PNG per icon, cached
on disk forever), the WARFRAME Wiki
crafting-ingredients page (one fetch on app open, with a bundled fallback),
and GitHub Releases for update checks in installed builds. There is no
telemetry, no crash reporting and no accounts.

## Good to know

- **Farm ranking** comes from drop tables bundled at build time
  (`resources/drop-rows.json`), so it works offline and updates whenever you
  rebuild the data — not from anything fetched at runtime.
- **Relic popups** list every reward the relic still needs from you with
  rarity and odds, plus the missions it drops in (rotation and chance).
  Vaulted tables show a "not currently dropping" note instead.
- **The relic overlay** reads the same EE.log tail as the login watcher, so
  it needs memory-scan consent; the toggle is Settings → Relic helper
  overlay. It hides when the picker closes, when you turn it off, or after 2
  minutes as a safety net.
- **Crafting-ingredient warnings** clear themselves as the consuming weapons
  get mastered. If the wiki fetch fails, the app falls back to the bundled
  WFCD-derived dataset — worst case the warnings stay hidden.
- **Icons** are DE game art — item art and relic art alike — fetched from
  browse.wf first and, when the mirror doesn't carry an icon yet (it lags
  game updates), from DE's own content CDN by content hash; everything is
  cached on this PC under `<userData>/icon-cache/`. Settings → Item icons
  offers **Download all icons** (~90 MB, one batched pass) so browsing works
  fully offline; failed lookups fall back to letter tiles (relics to their
  tier-colored table id) and are not retried until restart.

## Auto-update

Installed builds check GitHub Releases ~8 seconds after startup and show the
state under **Settings → Updates**: check manually, download with a progress
line, then _Restart to update_. Downloads are never silent — you press
Download, installing is your decision. The portable `.exe` has no update
metadata by design, and dev runs stay offline. Builds are unsigned for now;
the updater verifies file hashes from `latest.yml` rather than Authenticode
(see [`docs/signingPlan.md`](./docs/signingPlan.md)).

## Terms of service

Warframe's ToS prohibits third-party tools that interact with the game
process. The memory-scan inventory path (the same approach used by Senpai,
WFHelper and AlecaFrame) is the single biggest risk in this project, so:

- it is **opt-in**: a consent gate is shown before anything touches the game
  process, and it is revocable at any time in Settings;
- the entire scanner lives under `main/scan/` so a fork can delete it
  wholesale and keep a fully working import-only app;
- use it at your own risk — the authors are not responsible for account
  consequences. EAC has so far tolerated these tools; that can change.

Everything else (import JSON / lastData.dat, checklist, drop data) touches
nothing but local files.

## Building from source

You need Node 22 or newer and npm (the repo uses `package-lock.json`).

```
npm ci
npm run hooks:install   # one-time per clone: enables the pre-commit lockfile guard
npm run dev             # renderer on :5173 + Electron window, auto-reloads
npm run smoke           # headless boot check: prints "shell mounted: true"
```

`hooks:install` points git at `.githooks/`, whose `pre-commit` hook runs
`scripts/check-lockfile.mjs` (also runnable by hand as `npm run
check:lockfile`): a commit may not change `package.json` without also
updating `package-lock.json`, because CI installs with `npm ci` and fails
the moment the two drift apart. Bypass with `git commit --no-verify` if ever
needed.

Windows 10/11 or Linux (Ubuntu 24.04 tested).

### Item and drop data

Data is built from pinned open datasets at dev time (no runtime game-data
redistribution):

| Command               | What it does                                                                     |
| --------------------- | -------------------------------------------------------------------------------- |
| `npm run db:build`    | Merge `warframe-public-export-plus` + `@wfcd/items` → `resources/item-db.json`   |
| `npm run db:report`   | Fetch drops.warframestat.us (cached in `.cache/`), print best-farm rows per item |
| `npm run db:fixtures` | Regenerate the golden test fixtures from the installed data packages             |

Bumping `@wfcd/items` or `warframe-public-export-plus`? Follow the checklist
in [docs/wfDataBump.md](docs/wfDataBump.md): db rebuild, fixture
regeneration, and where item counts live (the e2e count assertions are
derived from `resources/item-db.json`, so they never need a manual pin).

If DE changes the memory layout, edit `resources/scan-profiles.json`
(pattern + offsets) — no rebuild needed.

### Quality gates

```bash
npm run lint
npm run typecheck        # renderer + electron tsconfigs
npm run format:check
npm run check:colors     # no raw hex outside token files
npm test                 # vitest unit + React component tests
npm run test:coverage    # v8 coverage; core logic stays 100% line+branch
npm run test:e2e         # Playwright (_electron) boots the real built app
npm run test:packaged    # boots the built artifact in release/ and smoke-tests it
```

Core logic (`main/`, `shared/`) must stay at 100% line and branch coverage;
thresholds live in `vitest.config.ts` and CI fails on any regression. The
E2E suite seeds a userData dir with a fixture inventory, drives the real
dashboard, grids, relic overlay and detail popups, and needs no browser
download — it drives the app's own Electron binary.

Automated tests can't touch the live game or the desktop shell — window
chrome, themes, real memory scans, the EE.log watcher, file dialogs, wiki
cross-checks and installers are verified manually.

### Packaging

```bash
npm run dist:win         # portable .exe + NSIS installer (unsigned)
npm run dist:linux       # AppImage
npm run test:packaged    # after dist: boots the release/ artifact, WFC_SMOKE=1
```

Artifacts land in `release/` as
`Cephalon Menrva-<version>-Portable.exe`, `-Setup.exe` and `.AppImage`. CI
builds and smoke-tests them on `v*` tags.

## Credits

- Digital Extremes' Public Export
  ([warframe-public-export-plus](https://github.com/calamity-inc/warframe-public-export-plus)):
  item data, images, recipes and relic tables
- [WFCD](https://github.com/WFCD) community projects: the item database
  ([warframe-items](https://github.com/WFCD/warframe-items)) and drop tables
  ([drops.warframestat.us](https://drops.warframestat.us))
- [browse.wf](https://browse.wf): item icon mirror, with DE's content CDN
  (`content.warframe.com`) as the hash-addressed fallback
- [Sainan/warframe-api-helper](https://github.com/Sainan/warframe-api-helper)
  and Senpai: the auth-string + inventory-endpoint approach this app's
  scanner follows
- AlecaFrame: the `lastData.dat` format the import reads
- [WFHelper](https://github.com/WFHelper/wfhelper): the interface and
  behaviors this app is modeled on. Development moved to the actively
  maintained fork [SunlessDantes/WFHelper](https://github.com/SunlessDantes/WFHelper),
  which is also the reference for the login-response fallback: after game
  build 2026.12.08 the `?accountId=` query only lives in the request buffer
  in flight, so the fork rebuilds the auth string from login.php's response
  (`"Nonce":` + nearby `"id":"…"`), which stays in memory for the whole
  session

## Disclaimer

Unofficial fan project, not affiliated with or endorsed by Digital
Extremes. "Warframe" and related assets are property of Digital Extremes
Ltd.

## License

[MIT](LICENSE). The bundled Barlow and Rajdhani fonts are licensed under the
SIL Open Font License 1.1 — both license texts ship inside the app and in the
About dialog (the ⓘ icon beside the settings cog).
