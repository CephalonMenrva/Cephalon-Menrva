# Changelog

All notable changes to Cephalon Menrva are documented here.
This project follows [Semantic Versioning](https://semver.org/).

## [0.7.2] - 2026-12-26

### Added

- **"Run in background" toggle for the overlay** (Settings → Relic helper
  overlay): the prewarmed overlay window used to keep the app process alive
  after the app window was closed — the EE.log watcher and toggle hotkey
  then ran invisibly, and the panel could pop up over the game while
  Cephalon Menrva appeared to be off. Closing the app window now exits the
  app (overlay included) by default; enabling the toggle restores the old
  keep-running behavior for players who want the overlay without the app.
- **Color-ring guide**: the Settings "Item status rings" card now shows a
  swatch legend for both palettes (normal + color-blind), and a compact
  legend row appears on the Warframes, Weapons, Excluded and Dashboard
  pinned-targets grids whenever rings are on — the swatches reuse the real
  card ring classes, so the guide can never drift from what cards draw.

### Changed

- **Dependency refresh** (npm-check-updates, 2026-12-26): Electron 45.7 →
  45.8, Vite 8.4.3 → 8.4.6, Playwright 1.65 → 1.66, ESLint 10.16 → 10.17,
  typescript-eslint 8.74 → 8.77, jsdom 31.0 → 31.3, koffi 3.4 → 3.5.1
  (the native memory-scan library), prettier/tsx/@types/node patch bumps,
  and the TypeScript 7 native-preview alias to 7.1.2. The WF data
  packages moved too — @wfcd/items 1.1276.58 → 1.1276.74 and
  warframe-public-export-plus 0.6.14 → 0.6.15 — and the bundled data was
  rebuilt per docs/wfDataBump.md: entry contents are unchanged (768 items,
  stamp-only diff; PEP normalized some SMG omega-attenuation values and
  @wfcd/items widened its damage arrays), golden fixtures regenerated.
- **Settings is now five tabs**: the long single scroll split into
  **General** (theme, updates, bundled data), **Inventory** (inventory +
  auto-refresh), **Overlay** (relic helper overlay, hotkey, background
  mode), **Items** (status rings + icon cache) and **Support**
  (troubleshooting logs). The cog always opens on General; tabs are proper
  ARIA tabs with arrow-key navigation. The old one-card relic helper section
  split into **Overlay behavior** (on/off, hotkey, run-in-background) and
  **Overlay contents** (which relics the overlay lists).
- **Overlay settings copy tightened**: the behavior blurb is down to two
  sentences, and the drag/EE.log details, the background-runner lifecycle
  note and the pinned-filters explanation now hide behind ⓘ hover hints
  (also revealed on keyboard focus).
- **Settings on/off buttons are real toggle switches**: the Relic overlay,
  Run in background, Show rings and Color-blind palette controls became
  sliding switch controls (role="switch" + visible On/Off state) instead of
  bordered text buttons.

## [0.7.1] - 2026-12-26

### Added

- **User-configurable overlay toggle hotkey**: the Relic helper overlay
  card in Settings gains a hotkey picker — a Ctrl+Alt+Space preset button
  plus a custom-combo recorder (letters, numbers, F1–F12, Space, Enter,
  arrows, Home/End/Page; Esc cancels). Combos another app already owns, or
  ones without Ctrl/Alt/Win, are rejected with an explanation and the old
  hotkey stays live. The fixed Ctrl+Shift+Space is retired: it clashed with
  Warframe's own keybinds, so the default is now Ctrl+Alt+Space — existing
  installs pick it up automatically.
- **Update arrow beside the settings cog**: when the updater has a new
  version, a ↓ button appears right of Settings — hovering it says "New
  update available" with the version, clicking starts the download (the
  button shows the percent while it runs), and once the update is staged a
  click restarts the app to apply it. The Settings updates card stays as
  the full control surface.
- **Prime variants bar on the dashboard**: the "Prime variants: X/Y mastered"
  rollup gains a progress bar in the same style as the Warframes/Weapons
  sub-bars, with the same 1-decimal rounding so every dashboard bar agrees.
- **Last-updated stamps**: the status bar's inventory segment names the
  import date ("inventory: 8 items · 12/22/2026"), and the Bundled-data card
  lists the item-database and relic-table build dates each bundle records
  (drop-rows.json carries no stamp of its own).

### Changed

- **Bundled data, one line per source**: the status bar's single "data:"
  segment splits into items / drops / relics segments, each mirroring its
  own readiness — a corrupt item DB no longer hides healthy drop or relic
  data — and the Settings "Bundled data" card lists every source on its own
  line instead of one merged sentence.

## [0.7.0] - 2026-12-22

### Added

- **Overlay hotkey toggle (Ctrl+Shift+Space)**: EE.log flushes its picker
  lines lazily (20+ s of lag observed in a live session), so the automatic
  overlay can appear long after the relic screen is open. One press of
  Ctrl+Shift+Space now shows or hides the prewarmed panel instantly (~100 ms,
  without stealing focus from the game); the automatic EE.log detection stays
  as the no-hands layer, and a manual show re-uses the last known tier (or
  falls back to the era chips).
- **Overlay era lock for pre-mission screens**: the game's pre-mission relic
  screen restricts relics to an era (e.g. "NEO ERA") but EE.log carries no
  tag for it, so whenever auto-detection is silent the overlay shows small
  era chips (Auto / Lith / Meso / Neo / Axi / Requiem / Omnia); the choice
  persists, and an in-mission mission tag always overrides it.
- **Overlay responsiveness**: the overlay window is now prewarmed (created
  hidden) at startup, so the first picker open shows instantly instead of
  paying window creation + page load; and a ✕ button (or Esc / h) hides it
  immediately — EE.log carries no line when the relic screen is left back to
  the hub, so automatic closing there waits for the next UI to load. Every
  overlay step (prewarm, shown, hidden, manual hide, renderer load) is
  written to `main.log` so timing complaints are diagnosable after the fact.
- **Overlay list filter**: the relic helper overlay gained a setting for
  which relics it lists — every owned relic that can still drop something
  you need (default), only relics tied to pinned ("working on") items, or
  pinned-related relics first with the rest below.
- **Release notes write themselves**: the release job extracts the current
  version's CHANGELOG section into `release-notes.md`, which
  electron-builder publishes as the GitHub Release body — no more
  hand-typing notes in the release UI after a tag goes out.

### Fixed

- **The overlay no longer floats over your desktop when you alt-tab away**:
  it now watches the game's focus line in EE.log (`WM_ACTIVATEAPP`). The
  panel steps aside 2 s after the game loses focus (quick alt-tabs don't
  blink it) and comes back on refocus — but only if the relic picker is
  still open, with a short settle delay so a picker you closed while away
  doesn't flash a stale panel back. This was the "overlay is slow / still
  there when I come back" lingering: telemetry showed show/hide itself was
  always fast; the panel was just sitting on top of everything while the
  game was unfocused.
- **Overlay focus no longer waits on EE.log's flush timing** (Windows): the
  game writes its focus lines to EE.log lazily — one session kept 37 s of
  them buffered — so the overlay also asks Windows directly every 500 ms
  which process owns the foreground window. Hiding is now near-instant
  regardless of log flushes, the EE.log path stays as the fallback
  (non-Windows), and a picker that opens while the game is _already_
  unfocused steps aside too instead of floating over the desktop.
- **Settings writes no longer disturb the EE.log watcher**: era-chip clicks,
  filter changes and toggles used to restart it, and each restart re-seeded
  the tail at end-of-file — silently skipping any picker/focus line written
  in the gap. Only a scan-consent change re-arms it now.
- **The troubleshooting log has its own Settings section**: "Show
  troubleshooting log" and "Export log…" moved out of the Inventory card
  into a dedicated card with an explanation of what the log contains.
- **The overlay can no longer sit blank when its page load stalls**: a
  failed renderer load (dev-server hiccup) used to leave the prewarmed
  window invisible-but-"shown" with every open event buffered, so the panel
  only appeared — minutes later — once the page finally loaded (and the ✕
  couldn't be clicked on a blank panel). Failed loads are now retried and
  logged.
- **The era chips are labelled and larger**: they are the only way to limit
  the list on pre-mission relic screens, so they no longer hide in plain
  sight.
- **The overlay is transparent again**: no background fill at all — just a
  thin outline over the game instead of an opaque box — and you can drag it
  anywhere; the position is remembered across restarts. The default sits
  where the old top-right corner panel was, 6% of the screen height lower.
- **The overlay only lists relics you own**: the in-game picker only offers
  relics from your inventory, so tables the account does not own were noise
  while picking. They are hidden now; each row shows the owned copies
  (e.g. `I3 · E1`) and the full reward list on hover.
- **Overlay rows are readable**: a larger panel (420×540, up from 340×460)
  and a tighter owned-count column fit whole relic names instead of clipping
  everything to a couple of characters.

## [0.6.0] - 2026-12-18

### Added

- **"Next easiest targets" is back — as a grid**: the dashboard section
  (hidden ahead of the first public build) returns reworked into a grid of
  the next 5 easiest unmastered targets. Each row shows the item's art and
  build price beside a chip grid of the parts still needed — blueprint chips
  for unowned parts, ingredient chips with the quantity left to get
  (needed − have) on a badge — and rows open the item detail popup. The old
  text list and its `SHOW_NEXT_EASIEST` flag are gone.
- **Honest "next easiest" ranking**: items that track only one part (a
  market buy, an alert, a quest — no farmable blueprint behind them) are
  weighted down so genuinely farmable targets lead the grid, and Kuva
  weapons — the whole Kuva Fortress mechanic, not a farm list — stay hidden
  unless they're the last unmastered targets left. Grid rows also drop the
  build-price label.
- **Hover a "next easiest" chip to see where to hunt it**: blueprint and
  ingredient chips carry the item's top farm locations in their tooltip -
  mission names with rotation and drop chance, relic tiers, or vendors -
  straight from the bundled drop tables the detail popup uses. Items the
  drop tables don't cover keep the plain tooltip.

### Fixed

- **New-content icons show up again**: browse.wf's icon mirror stopped
  syncing in April 2026, so every Warframe and weapon added since
  (Citrine Prime, Narin, Styanax Prime, Orion & Sirius / Sirius & Orion,
  Afentis Prime, Nunchasa, Steflos Prime, Aksondol, Athodai Prime,
  Corufell Prime, War Prime, Wrath, …) rendered as a letter tile. The icon
  cache now falls back to DE's own content CDN
  (`content.warframe.com/PublicExport<path>!<contentHash>` — the same
  hash-addressed URL shape browse.wf's own resolver uses), with the content
  hashes for all 969 bundled icons generated from PEP's ExportImages
  manifest at `db:build`. The mirror stays the primary source; the fallback
  only kicks in when it 404s. Items whose art isn't in DE's manifests yet
  get theirs from the wiki fallback below.
- **Wiki art for post-sync content**: seven items from Update 45's
  days-old batch (Brysko, Kullervo Prime, Dabormu, Rain & Shine, Vondar,
  Rauta Prime, Vitrica Prime) rendered letter tiles even with the CDN
  fallback — DE's manifests don't carry their art at all yet. `db:build`
  now resolves null-icon entries against wiki.warframe.com's page images
  (name lookup with the wiki's Prime slash-title rule) and bakes
  `/wiki/<file>` refs into the DB; the icon cache fetches those at runtime
  through the same cache and negative-cache pattern as every other source.
  Game art is never bundled (terms.html) — it's fetched and cached in
  userData like the rest. Blueprint parts and ingredients keep their letter
  tiles, and a wiki outage just leaves the DB as it was.
- **Weapon sub-tabs start at the top**: scrolling deep into Primary and
  then clicking Secondary used to drop you at the same scroll offset in
  the new category. The grid now resets its scroll whenever the sidebar
  category changes, so every sub-tab opens at the top of its list.
- **"LLevel" bounty typo gone**: bounty farm locations read like "Fortuna
  Bounty LLevel 5 - 15 Orb Vallis Bounty" — the drop pipeline prefixed an
  "L" onto the upstream level string, which already begins with "Level".
  All 2,221 affected rows are corrected (rebuilt from the same cached drop
  data, so nothing else moved) and the formatter no longer adds the stray
  letter, so the next data refresh stays clean. Upstream's double spaces
  ("Level 50 - 55") are collapsed too.

## [0.5.2] - 2026-12-18

### Changed

- **Relic popups show every drop, not just what's left**: the detail popup
  lists the relic's full drop table — rewards you already have stay visible
  with a ✓ owned indicator instead of vanishing, so you can see what you've
  already cracked out of a table. Still-needed rewards keep the odds panel
  (owned ones don't need farming math). Relic search now matches the full
  drop list, so you can find which relic still drops an item you mastered.

### Fixed

- **Relics now load in packaged builds**: `relics.json` was never listed in
  electron-builder's `extraResources`, so every installer since the Relics
  view shipped (through 0.5.1) booted with the view stuck on _Loading
  relics…_ forever — the dev checkout worked because it reads the file
  straight from the repo. The packaged smoke test now also requires a
  `relics loaded: N tables` marker (verified to fail when the resource is
  missing), and the Relics view surfaces load failures as an error message
  instead of an endless spinner.

## [0.5.1] - 2026-12-16

### Fixed

- **Crafted-but-unranked items no longer stage as "Parts"**: owning an item
  (frame, weapon, archwing) at 0 XP — built in the foundry but never ranked —
  now stages as **built** and lands under the _Unmastered_ filter instead of
  showing up as a parts-missing partial. DE lists blueprints under their own
  `…Blueprint` uniqueNames, so owning the item's own uniqueName always means
  it was assembled; the old ladder only reached "built" once the first XP
  ticked in (Lavos Prime, Bonewidow, Elytron, Fulmin, Mausolon were affected).

### Changed

- **E2E item-count assertions derive from the bundled DB** instead of a
  hardcoded pin, so a future `@wfcd/items` / PEP bump can't stale them again
  (the 761 → 768 refresh broke CI this way). `docs/wfDataBump.md` now
  documents the whole bump checklist — rebuild, fixture regen, and where
  counts live.

## [0.5.0] - 2026-12-14

### Added

- **Relic run odds**: every relic reward you still need now carries a
  one-line estimate — e.g. `≈50 runs · 90% ≤114 (Intact)` — and a new **?**
  button opens a per-reward odds panel: a refinement-state selector
  (Intact / Exceptional / Flawless / Radiant, defaulting to the best state
  you own), a forward line for the copies already cracked ("You own 2 Radiant
  → 19.0% chance at least one has it"), and a confidence ladder — average,
  median, and the run counts for 90 / 95 / 99% confidence. The math is
  solo-only (cracks you open yourself) and geometric-distribution
  **confidence, not certitude**: Warframe has no pity timer, so no run count
  guarantees a drop. Backed by a pure math module anchored to the wiki squad
  table and relics.json schema 2, which now carries per-state chances for
  every reward across all 840 tables — known upstream gaps (Meso D1 is
  missing one common row in every state) are normalized automatically, and
  Intact-only tables like Requiem ETERNA offer only the states they have.
  Plan + write-up: `docs/relicOddsPlan.md`.
- **`db:report` relic sanity flags**: the report now checks every relic
  table's per-state chance sums against 100% (deviations point at upstream
  data gaps — Meso D1 sums to 74.66–83.34% depending on state) and lists
  tables missing refinement states, so data drift is visible before it
  reaches the odds UI.

### Changed

- **Dependency modernization**: React 18 → 19, vite 7 → 8 (+
  @vitejs/plugin-react 6), TypeScript → 7 native `tsc` (the TS 6 API stays
  aliased in for typescript-eslint until it supports TS ≥ 7.1 — upstream
  issue #10940), Electron 42 → 45, lockfile v2 → v3, plus PEP 0.6.13 →
  0.6.14 with @wfcd/items 1.1276.58 (item DB rebuilt) and in-range bumps
  across the tree (koffi 3.5, jsdom 31, eslint 10, …). The v0.4.1
  packaged-build checks (ELC-1…4, Manual Test 06) still cover Electron 45.

## [0.4.1] - 2026-12-14

### Fixed

- **Inventory auth on 2026.12.08+ game builds**: that build often leaves the
  `?accountId=` query string only in the buffer of a request in flight, gone
  by the time a scan runs. The inventory refresh walk now collects both auth
  signals at once: the query string with its original semantics, plus a
  fallback that rebuilds the auth string from the `login.php` response still
  resident in game memory (the "Nonce" digits and the account id beside
  them). The fallback only wins when no query-string candidate reached the
  accept threshold, and logs stay masked to the account id - never the nonce.
- **Docs wording**: the memory-scan warning explains itself in human terms
  and says Kuva instead of Dax; the docs footer trademark line was tidied.

### Changed

- **The project moved to the `CephalonMenrva` GitHub organization**: every
  download, release and docs link now points at `CephalonMenrva/Cephalon-Menrva`,
  and the app's update feed (`build.publish`) follows - builds made from this
  version check the org repo for updates.
- **Tagged CI runs publish a real GitHub Release**: the release job builds
  with `--publish always`, so the tag's Release carries the installer,
  portable .exe, AppImage and `latest.yml` - the feed electron-updater reads -
  instead of leaving artifacts trapped in the workflow run. Releases publish
  immediately (no draft); the workflow artifacts are kept as a debug copy.
- **CI stability**: the lockfile is synced with the auto-installed peer deps
  (`npm ci` works on a clean checkout again) and the coverage gate is a 92%
  hard floor with soft warnings below the 100% target.

## [0.4.0] - 2026-12-12

### Added

- **First-run welcome popup**: a fresh install now opens with a single gate
  asking the two things it cannot decide for itself — memory-scan consent (the
  DE ToS note, **Allow memory scan** / **Not now**) and the color-blind ring
  palette (**Enable** / **Keep standard**), with the current values
  pre-selected. **Get started** saves both picks in one write; skipping (the
  button, the backdrop or Escape) just records the popup as seen. A new
  `welcomeAsked` setting keeps it from ever interrupting again — both choices
  stay changeable in Settings.
- **Parts browser covers materials**: the Parts view now indexes every
  crafting ingredient from the recipe data alongside the blueprint parts —
  resources (Orokin Cell, Alloy Plate, …) and weapon part items ("Acceltra
  Prime Barrel") — with the same ✔/✘ owned marks, consumer lists and search.
  The filter row grows **Parts** and **Materials** chips next to All/Missing,
  and the summary line reads `N blueprints · M materials · K not owned`. The
  own-blueprint tile never doubles as a material row.
- **Clear cache for inventory**: the Inventory card grows a **Clear cache**
  button that deletes the stored snapshot (memory + `inventory.json`) and
  resets every view to the "no inventory" state — settings, consent and pins
  are kept. Built as a manual-testing aid: back to a blank slate in one click,
  no restart and no hunting for `%APPDATA%` files.
- **Sync now + consent where the schedule lives**: the Auto-refresh card grows
  a **Sync now** button (manual scan → fetch → store, no waiting for a timer
  tick) and, while memory-scan consent is missing, a **Grant consent** button
  with a "schedule is paused" warning — the ToS gate opens right there in the
  card instead of hiding behind Inventory → Refresh from game. Picking a
  refresh interval without consent opens the gate immediately, so the choice
  can never silently do nothing again.
- **Relic art**: relic tiles, popups and the relic-helper overlay rows now
  show the relic's in-game icon (PEP variant art served through the
  `wfc-icon://` cache like item icons) — the art of the best-quality copy
  you own, falling back to the standard Intact art when you own none.
  Tables without art keep the tier-colored table id as the tile, and
  "Download all icons" now includes the ~24 relic files alongside the item
  icons so the whole grid works offline.
- **Parts view**: a new **Parts** sidebar entry (between Weapons and Relics)
  lists every distinct blueprint part across the whole checklist as an icon
  grid, sorted by name, with ✔/✘ owned marks and how many items need each
  one. Search matches part names **and** the items that consume them (the
  "which weapons need this blueprint?" lookup), an **All / Missing** chip
  pair partitions by ownership, and selecting a part reveals its "Needed by"
  list — clicking a consumer opens the item's detail popup, where the ranked
  farm locations live.
- **Dashboard category cards**: the "By category" bars became clickable icon
  cards (letter tile like the sidebar nav) with `X/Y · N%`, a progress bar
  and the prime rollup line — clicking Warframe opens the Warframes view,
  clicking a weapon category opens Weapons pre-filtered to it.
- **Prime/non-prime filter chips**: the Warframes and Weapons toolbars grow
  an **All / Prime / Non-prime** chip group beside the stage filters, with
  live counts over the current category (167 of the 761 items are prime).
  The dashboard headlines a prime rollup ("Prime variants: x/y mastered")
  and annotates every category bar with its prime count.
- **Detail popup: blueprint parts icon grid + "Blueprint requires"**: parts
  render as icon tiles using real PEP art (421 of 427 part tiles now carry
  icons — component blueprints resolve through `ExportResources`) via the
  `wfc-icon://` cache, with the letter-tile fallback for the rest. Under
  them, a **Blueprint requires** grid lists every crafting ingredient across
  the item's own and its parts' recipes (`ExportRecipes`) as an icon tile
  with `have/needed` counts from your inventory — green when stocked, amber
  when short. Mastered rows hide the foundry list like the farm sections.

- **Troubleshooting log**: every inventory-sync step (refresh trigger, game
  process found/missing, memory-scan stage, fetch, parse, save) now appends a
  timestamped line to `<userData>\logs\main.log` — packaged builds have no
  console, so failures left no trace at all before. The log rotates once at
  512 KB, never blocks the app on disk errors, and the auth nonce is never
  written (account id only). Settings → Inventory grows a **Show
  troubleshooting log** link that reveals the file and an **Export log…**
  action that saves a copy to a folder of your choice (e.g. straight to the
  Desktop) so it can be attached to bug reports.

- **Project website**: a static GitHub Pages site under `docs/` — landing
  page with feature tabs and theme gallery, full FAQ, privacy and terms,
  and install / inventory / completion / relics / troubleshooting docs. No
  framework and no build step: plain HTML/CSS/JS styled from the app's own
  Orokin-gold tokens, bundled OFL fonts, and real app screenshots. Enable
  via repo Settings → Pages (branch `main`, folder `/docs`).

### Changed

- **The status bar tells "game closed" apart from breakage**: a refresh that
  cannot find the Warframe process now reports a benign _Warframe not running_
  instead of the generic _import failed_ — the game simply isn't open (the
  normal state when gaming and other heavy apps don't mix), the stored
  snapshot stays valid and nothing is broken. Settings spells out the next
  step ("start the game and press Refresh now, or import a snapshot").
- **Update feed now points at the real repo**: the GitHub `publish` config
  moves from the old placeholder repo names to `CephalonMenrva/Cephalon-Menrva`
  (the rebranded project name under the actual GitHub account), so releases
  published from CI land where the built app checks for updates. The
  v0.3.0 note about still pointing at old repo names is resolved.
- **About moved out of Settings into its own dialog**: an ⓘ icon labeled
  "About" now sits beside the settings cog at the bottom of the sidebar and
  opens the About dialog (version, WFHelper attribution, Digital Extremes
  disclaimer, expandable MIT + SIL OFL font texts) — Settings is about
  settings again.
- **"Next easiest targets" hidden from the Dashboard**: the ranked list is
  tucked away ahead of the first public build while it gets reworked into a
  dedicated side tab (with a grid of the next 5 targets on the dashboard) —
  see the feature TODO. The section stays in the code behind a flag
  (`SHOW_NEXT_EASIEST` in `DashboardView`), so it returns with that feature.

### Fixed

- **Auto-refresh that silently never ran** (and a restart that loaded
  nothing): the timer and the EE.log login watcher both no-op without
  memory-scan consent, so a saved interval did nothing forever with no
  visible reason — and neither path fetches at startup (the watcher tails
  from EOF, the timer waits a full interval), so relaunching with the game
  open stayed empty until the first tick landed. The Auto-refresh card now
  surfaces and requests consent (see Added), and a restart with consent
  granted, a schedule armed and the game running fetches the inventory once
  at startup — silently skipping when the game isn't running or the interval
  is Off, so a cold start never paints an error over a good snapshot.
- **Windows memory scan that found nothing** (the "sync failed" behind the
  auto-refresh bug): the region walk stopped at the very first region of the
  game's address space — the null-page guard sitting at address 0 — so the
  scan yielded zero regions and every refresh ended in "no auth string found
  in game memory", whatever the consent state. The walk now only bails on a
  zero-size region (the one case that could loop forever), and the readable
  pages filter picked up PAGE_WRITECOPY. Verified against a live game:
  ~2.7 GB walked, auth string extracted, inventory.php answered.
- **Sync that failed on DE's current response shape** (the third link in the
  chain above): `inventory.php` no longer answers with the senpai-era
  `{Inventory, ItemLevels}` payload — DE switched to grouped category arrays
  (`Suits`, `LongGuns`, `MiscItems`, `Upgrades`, … rows of
  `ItemType`/`ItemCount`/`XP`), sometimes wrapped in an `InventoryJson` /
  `payload` / `data` envelope, so every refresh died in the parser with
  "neither Inventory nor ItemLevels" no matter how good the scan was. The
  parser now merges both formats: envelope unwrapping (object or embedded
  JSON string, bounded depth), then grouped rows contribute counts and
  XP-derived mastery — any XP floors up to level 1 so a crafted weapon still
  stages as "built", 180k XP caps at mastery — while legacy files keep
  importing exactly as before.
- **"Blueprint requires" grids that came up empty or incomplete** (Cedo Prime
  showed nothing; Hydroid & co. missed their own blueprint's cost): the item
  DB recipe join now keys on PEP `resultType` — the exact item a recipe
  produces — instead of the blueprint basename, falling back to the basename
  join only when no recipe produces the item (keeps the Artax / Laser Rifle
  sentinel cases resolving). Items produced by several recipes are tie-broken
  by the canonical `<Target>Blueprint` name, then by a display-name slug
  match (Brakk, Detron, Dragon Nikana, Sheev); anything ambiguous still shows
  nothing rather than a wrong cost. This resolves 651 of 761 items (was 362)
  and surfaces ~1,200 ingredient rows that were unreachable before — every
  Prime weapon blueprint, the archwing frames, and starter weapons like
  Braton/Lato/Skana. The 110 items that still have no recipe in the pinned
  PEP 0.6.13 snapshot are reward/syndicate/quest items plus six newer than
  the snapshot; they are flagged in the workspace TODO.
- **An item's own blueprint now shows in its own "Blueprint requires" grid**
  (Cernos Prime report): when a recipe resolves, the built item itself joins
  the grid as a tile with `have/needed` counts from the inventory (0/1 →
  1/1 once crafted) and its PEP icon.
- **Inventory sync works again** (2026-12-12): DE's patch that same day
  restored the auth string's layout in game memory, ending the 2026-12-11
  breakage without any app-side change — the first end-to-end sync logged
  in full (1,288 entries normalized, `inventory.json` written, timer
  refreshes firing).
- **App "not responding" while syncing**: the memory scan ran as one giant
  blocking walk on Electron's main thread — every Sync click froze the whole
  window for minutes on a logged-in game, and a failed scan could freeze it
  even longer (it walked memory twice before reporting). The region stream
  is now async: the backends hand over committed-memory chunks one at a time
  and let the event loop breathe between reads, so IPC, window messages and
  rendering keep flowing for the whole walk. Pattern search also got faster —
  a native first-byte scan (`?` is rare in binary memory) plus a byte-wise
  tail check replaces the all-JS nested loop, turning the dominant cost of a
  multi-GiB pass from minutes into seconds. And the status bar / Settings now
  show **"scanning memory…"** before the walk starts, so a slow scan looks
  like progress instead of a dead window.

## [0.3.0] - 2026-12-04

The Cephalon Menrva release: the project's final name, weapon categories
on a 761-item database, item status rings, detail popups with in-popup
farm locations, and crafting-ingredient warnings. Release notes:
`release-notes-v0.3.0.md`.

### Changed

- **Weapon sidebar categories default open**: the Primary/Secondary/… list
  under Weapons is unfolded on first launch and the open/closed choice is
  persisted with the rest of the sidebar state (collapsing it now survives
  restarts).
- **Pinned targets are now full item cards on the dashboard**: the
  "Pinned targets" section moved directly under the headline and renders
  the same `ItemCard` tiles as the checklist grids (icon, status ring,
  parts/level corner stats, crafting warnings); clicking a pinned card
  opens its detail popup and the pin star unpins from the dashboard.
- **Renamed to Cephalon Menrva**: the product takes its final name across
  windows, artifacts and identifiers — package `cephalon-menrva`, product
  `Cephalon Menrva`, appId `com.cephalonmenrva.app`; installers are now
  `Cephalon Menrva-<version>-Setup.exe`, `-Portable.exe` and `.AppImage`.
  The app-data folder moves to `%APPDATA%\Cephalon Menrva` (Linux
  `~/.config/Cephalon Menrva`); on first launch the app copies existing
  inventory, settings, overrides and the icon cache over from the old
  `wfcompletionist` folder (nothing is deleted). The GitHub `publish`
  config still points at the old repo names until the repository moves.
- **Weapons split into categories in the sidebar**: the Weapons nav entry
  unfolds into **Primary / Secondary / Melee / Archwing / Companion /
  Modular / RailJack** — clicking a category drills the grid into that
  category (heading shows `Weapons / <category>`, chips count only it);
  clicking Weapons itself resets to all. The item DB grew from 704 to
  **761 items**: Archwing (suits + arch-guns + arch-melee, 33) and
  companion weapons (24) are now tracked; Modular and RailJack have no
  masterable rows in the current data packages and fill automatically once
  upstream marks any.
- **Settings moved to a cog**: the sidebar lists Dashboard / Warframes /
  Weapons / Relics only; Settings now lives behind a ⚙ cog pinned to the
  bottom-left (works collapsed too). Sidebar orders saved before the move
  load cleanly with the old Settings entry dropped.
- **Grid edge padding**: the scrollable grid zone gained a small padding so
  the status rings on edge cards are no longer clipped at the top, bottom,
  left and right borders.

### Added

- **About section in Settings**: app name + version, a link to WFHelper
  (opens in the system browser), the "not affiliated with Digital Extremes"
  disclaimer, and expandable license texts — the repo's new `LICENSE`
  (MIT) plus the SIL OFL 1.1 notices for the bundled Barlow/Rajdhani fonts.
  All texts are inlined from the actual license files, so they can't drift.
- **Crafting-ingredient warnings (M6.8)**: weapons that are consumed as
  building materials by other weapons (e.g. Cernos → Mutalist Cernos,
  Bolto ×2 → Akbolto) now carry a **!** badge on their card. The check runs
  on app open against the WARFRAME Wiki guide page
  (_Weapons Required as Crafting Ingredients_); the badge only shows while
  at least one consuming weapon is **not mastered** and clears itself once
  those are — weapons you excluded (or that aren't masterable) never block.
  The detail popup lists every consumer with its stage. Offline or if the
  page ever moves, the app falls back to a bundled WFCD-derived dataset
  (`resources/crafting-usage.json`, built by `db:build`; verified identical
  to the wiki, 54/54 pairs incl. multiplicities). `WFC_CRAFTING_WIKI`
  overrides the page URL (dev/testing escape hatch).
- **Item status rings**: every Warframe/Weapon card is outlined with a
  colored ring showing where you are on it — **green** = mastered,
  **yellow** = blueprint or parts owned but not finished, **red** =
  blueprint still missing. Toggleable in Settings → Item status rings
  (on by default, persisted in `settings.json`). A **color-blind
  palette** option swaps green → blue and red → orange (yellow is
  unaffected by red-green color blindness). Mastered cards additionally
  carry a non-colour cue: DE's `IconNormalCompleted` art in the corner,
  visible with or without rings.
- **Grids fill the window (ultrawide-friendly)**: the Warframes / Weapons /
  Relics grids no longer stop at a fixed 560px band — the grid viewport is
  measured with a ResizeObserver and stretches to the full window height, so
  maximizing on an ultrawide/tall monitor shows many more tiles at once
  (columns were already unlimited via `auto-fill`).
- **Relics as a tile grid**: the Relics view now browses like Warframes/
  Weapons — windowed grid of WFHelper-style cards (`relics-grid`) where
  the tile art is the table id in the tier's color, with a needed-reward
  count badge, owned-state line and clamped needed-reward names. Click
  still opens the relic popup. The overlay keeps the compact relic rows.
- **Dashboard progress bars + pinned widget**: the headline card gains a
  full-width completion bar plus **Warframes** and **Weapons** sub-percent
  bars; “Pinned targets” now groups starred items into Warframes / Weapons
  (with an Other group when needed) and shows each one's progress — parts
  owned, mastery level or “Not started” — as a mini bar, so the things
  you're actively working on read at a glance.
- **Detail popups with ⓘ farm locations**: clicking a warframe/weapon
  card now opens a centered popup (Esc / backdrop / Close to dismiss)
  instead of the right rail. The whole item and each unowned part have
  an ⓘ button that expands its top farm locations (mission, rotation,
  chance, relic) in place from the bundled drop rows. Clicking a relic
  row opens a relic popup — owned states, the full “still needed”
  reward list with rarity/odds, and the same ⓘ button showing the
  **missions where the relic drops** (from the existing drop-row index;
  vaulted tables show a “not currently dropping” note).

### Fixed

- **Dashboard shows pins before the first inventory import**: the "Pinned
  targets" section was trapped behind the "inventory loaded" gate, so
  pinning items on a fresh install (no inventory yet) left the dashboard
  looking empty — "pin not showing on dashboard", reported three times.
  Pins are user overrides joined onto the item DB and need no inventory:
  pinned cards now render regardless (with the same all-"missing" stage
  visuals as the checklist grids until an inventory lands), while the
  completion headline, category bars and next-easiest targets stay gated
  on `hasInventory` where their numbers would be meaningless.
- **Status bar "data:" tells the truth**: the bottom bar hardcoded
  `data: not loaded` even while the bundled item DB was loaded, misleading
  users and debugging. It now mirrors the real database status —
  `data: 761 items` when ready, `data: load failed` on a build error,
  `data: not loaded` otherwise.
- **Icon downloads (all 694 failed in 0.2.0)**: warframe.market retired
  the flat asset slugs (`Ash.png`) that the bundled item DB carried, so
  every icon fetch 404'd. Icon art now comes from **browse.wf** using each
  item's DE asset path straight from PEP (`ExportWarframes`/`ExportWeapons`
  `icon` field) — no join needed and 698/704 entries have art; the other 6
  keep the letter-tile fallback. Cache filenames are the flattened asset
  path (DE reuses basenames across folders, e.g. melee vs secondary
  `Amphis.png`). `db:build` no longer calls the WFM API at all.

## [0.2.0] - 2026-12-03

The V2 feature release: relic tracking, relic-picker overlay, login
auto-refresh, WFHelper-style icon grid with cached icons, and
auto-update. Release notes: `release-notes-v0.2.0.md`.

### Added

- **Relic tracking view (M6.1)**: every relic table with drop data
  (~800, bundled as `resources/relics.json` from PEP `ExportRelics` +
  drop rows), tier-colored ids, owned Exceptional/Intact/Flawless/Radiant
  counts joined via projection uniqueNames, and a "still needed" reward
  list per relic filtered against unmastered checklist items. Search +
  needed/owned/missing filters, virtualized grid. Settings and DB status
  now report the relic catalog too.
- **Login auto-refresh (M6.2)**: EE.log tail watcher (Windows + Steam
  Proton paths, `WFC_EE_LOG` override) fires an inventory refresh on
  `MainMenu::LoginDone result=true`, deduped to one refresh per 30 s and
  gated by the same memory-scan consent toggle. Concurrent refreshes
  (button, timer, login) now share a single in-flight run.
- **Relic-picker overlay (M6.3)**: the same EE.log tail now detects the
  in-game relic picker opening/closing (open-line state machine with
  entry-echo + cooldown guards, `activeMissionTag` void-tier mapping).
  Opens a frameless always-on-top overlay window (no taskbar, never takes
  focus) listing only still-needed relics for that tier: tier header,
  search box, owned-state + needed-reward rows — ownership only, no price
  OCR. Auto-hide safety timer (2 min); Settings → Relic helper overlay
  toggle; consent-gated like M6.2. Covered by unit tests + E2E through a
  fixture EE.log.
- **Icon grid UI (M6.5)**: Warframes and Weapons browsing rebuilt as a
  WFHelper-style tile grid (`ItemCard` + windowed `VirtualGrid`): icon
  tile, stage badge + corner stat (owned parts / level), mastery rank
  bar, hover pin, dimmed missing cards. Item detail became a sticky
  right rail on wide windows. Toolbar stage chips carry live counts.
  Icons come from a local cache served over a custom `wfc-icon://`
  protocol: lazy per-tile fetch from warframe.market, negative cache for
  offline browsing, letter-tile fallback on failure, and a userData
  `icon-cache` folder. Settings → Item icons: _Download all icons_
  (batched, progress line) and _Clear cache_; first launch with items
  offers a one-time download prompt on the Dashboard. `WFC_ICON_BASE`
  env override for the CDN base. Unit-tested cache/prefetch logic,
  component tests, and E2E grid assertions (deterministic offline via
  letter-tile fallback).
- **Auto-update (M6.4)**: installed builds (NSIS setup + AppImage) check
  GitHub Releases ~8 s after boot; Settings → Updates shows the state
  with manual check, download (progress line) and _Restart to update_ —
  never silent (`autoDownload=false`). Update state folds through a pure,
  fully unit-tested state machine; electron-updater sits behind an
  injectable `UpdaterLike`. Unsigned builds by policy (hashes verified
  from `latest.yml`, no Authenticode); dev runs report "packaged builds
  only" gracefully. Version bumped to 0.2.0.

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
