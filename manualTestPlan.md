# Cephalon Menrva — Manual Test Plan

For human testers. Automated tests (unit, component, Playwright E2E) cover logic
and boot; **this plan targets what machines cannot verify**: real game data,
memory scanning, the EE.log login watcher, file dialogs, window chrome,
packaged installers, and how the UI actually looks and feels.

App version under test: ______ Build (commit / artifact): ______
Tester: ______ OS: ______ Date: ______

Result codes: `P` pass · `F` fail · `B` blocked · `N/A`

---

## 0. Setup

**Prerequisites**

- Windows 10/11 **or** Ubuntu 24.04.
- Warframe installed and up to date (for §6–§7 only).
- The app: either `npm run dev` from a checkout, or a packaged artifact
  (portable `.exe`, NSIS `Setup.exe`, or AppImage — see §9).

**Test files** (in a source checkout under `tests/fixtures/inventory/`):

| File                                           | Use                                            |
| ---------------------------------------------- | ---------------------------------------------- |
| `inventory-sample.json`                        | senpai-format inventory import                 |
| `snapshot-sample.json`                         | snapshot re-import (also what Export produces) |
| `lastData-sample.dat`                          | AlecaFrame `lastData.dat` import path          |
| `broken.json` (or a text file renamed `.json`) | bad-file rejection                             |

**Where app data lives** (for wipe/verify steps): the Electron `userData`
folder — Windows: `%APPDATA%\Cephalon Menrva`, Linux:
`~/.config/Cephalon Menrva`. Files: `inventory.json` (snapshot),
`settings.json` (consent, refresh interval), `completion-overrides.json`
(pins/exclusions).

**To start clean between suites:** quit the app, delete that folder, relaunch.

> ⚠️ §6–§7 attach to a running Warframe process. That is the same read path
> the app advertises, but testers who do not want their **main account**
> scanned should use an alt or accept the risk knowingly. The app never writes
> to the game process.

---

## 1. Shell, window & chrome (dev or packaged)

| ID      | Step                                                                  | Expected                                                                                                                                                                                                                                        | Result |
| ------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| SHELL-1 | Launch app with no saved data                                         | Frameless window, WFHelper-style dark chrome; sidebar shows Dashboard / Warframes / Weapons / Parts / Relics with the **cog (Settings)** pinned at the bottom-left; Dashboard shows the "no inventory" empty state; nothing blank or misaligned |        |
| SHELL-2 | Drag the title bar area; minimize, maximize/restore, close            | Window behaves like a normal window; close actually exits (no ghost process in Task Manager)                                                                                                                                                    |        |
| SHELL-3 | Click each sidebar entry                                              | View switches instantly, active item highlighted, no scroll-position bleed between views                                                                                                                                                        |        |
| SHELL-4 | Use the "move up/down" arrows to reorder sidebar entries; restart app | Order persists across restart; Settings is NOT in the reorderable list — the cog stays at the bottom. A sidebar saved before the cog move loads without Settings in the list                                                                    |        |
| SHELL-5 | Collapse the sidebar; restart                                         | Collapsed state persists; icons still identifiable by tooltip                                                                                                                                                                                   |        |
| SHELL-6 | Drag the sidebar resize handle to min and max                         | Content reflows, no text overlap; size persists across restart                                                                                                                                                                                  |        |
| SHELL-7 | Resize the window narrow (~900 px) and tall                           | Layout holds: status bar stays visible, lists get scrollbars, no horizontal page scroll                                                                                                                                                         |        |
| SHELL-8 | Status bar                                                            | Shows `inventory: …` (None / N items / importing…), `data: …`, and the app version at all times                                                                                                                                                 |        |

## 2. Themes

| ID      | Step                                                                                                    | Expected                                                                                                                                       | Result |
| ------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| THEME-1 | Settings → theme: try all five (Orokin Gold, Midnight Blue, Graphite, High Contrast Dark, Orokin Light) | Every element re-themes immediately (sidebar, cards, status bar, badges, relic tier colors) — no white-on-white or invisible text in any theme |        |
| THEME-2 | Pick a theme, restart app                                                                               | Theme is the same after relaunch                                                                                                               |        |
| THEME-3 | High Contrast Dark specifically                                                                         | Body text passes comfortable readability; focus outlines visible when tabbing                                                                  |        |

## 3. Checklist views (Warframes, Weapons)

Load test data first: Settings → Inventory → **Import inventory file…** →
`inventory-sample.json`. Status should read "N items, updated …".

### 3.1 Checklist contents (behavior unchanged by the M6.5 redesign)

| ID      | Step                                                                                                                                                                                                           | Expected                                                                                                                                                                                                                                 | Result |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| LIST-1  | Warframes view                                                                                                                                                                                                 | Header shows completion %; cards show name + stage badge (`Missing`/`Parts`/`Unmastered`/`Mastered`); prime variants are separate cards                                                                                                  |        |
| LIST-2  | Search "Ash Prime"                                                                                                                                                                                             | Case-insensitive, filters as you type, no crash on gibberish/emoji input; clear restores full grid                                                                                                                                       |        |
| LIST-3  | Stage filter: All / Missing / Parts… / Built / Mastered                                                                                                                                                        | Each filter changes the card set and the chip counts; combine with search                                                                                                                                                                |        |
| LIST-4  | Weapons view, scroll fast to the bottom and back (~760 cards)                                                                                                                                                  | Smooth (windowed grid), no flicker/blank cards, card heights constant                                                                                                                                                                    |        |
| LIST-4a | Sidebar → Weapons: the category list unfolds (▾/▸ toggles it); click **Archwing**                                                                                                                              | Heading shows `Weapons / Archwing`; only the 33 archwing items (suits, arch-guns, arch-melee) appear and the chip counts match; clicking **Weapons** itself restores the full list; categories are hidden while the sidebar is collapsed |        |
| LIST-5  | Click a card (e.g. Ash Prime)                                                                                                                                                                                  | Detail panel opens: parts listed with ✔/✘; each missing part shows a ranked "Where to farm" list (mission, relic tier, rotation B/A/C, chance)                                                                                           |        |
| LIST-6  | Sanity-check farm data against wiki.hunter-wiki.com for 2–3 parts (e.g. an Axi A1 part)                                                                                                                        | Location, rotation letter and drop chance match the wiki                                                                                                                                                                                 |        |
| LIST-7  | In detail: **Pin** → star appears on the card; Dashboard shows it under "Pinned targets". **Exclude** → card disappears and totals change. Undo exclude (button in the excluded notice / re-pin as applicable) | State persists across view switches and an app restart; `completion-overrides.json` appears in the data folder                                                                                                                           |        |
| LIST-8  | Mastered logic                                                                                                                                                                                                 | An item at level 30 with all parts shows `Mastered`; a fixture item with parts but level < 30 shows `Unmastered`                                                                                                                         |        |
| LIST-9  | Resize/maximize on an ultrawide monitor (e.g. 3440px wide)                                                                                                                                                     | Grid keeps adding columns as the window widens AND grows taller to fill the window (no fixed 560px band, no dead space below the cards); scrolling stays smooth                                                                          |        |

### 3.2 Icon grid & icon cache (M6.5)

| ID    | Step                                                                 | Expected                                                                                                                                                                                              | Result |
| ----- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| GR-1  | Warframes view with any inventory                                    | Responsive tile grid (~168px min columns); each card: icon area, name, stage badge, mastery rank bar bottom; mastered cards accent-bordered, missing cards dimmed                                     |        |
| GR-2  | First launch with an inventory containing icons                      | Dashboard shows a one-time "download item icons?" prompt; **Later** dismisses and the prompt never returns (also after restart)                                                                       |        |
| GR-3  | Accept the prompt, or Settings → Item icons → **Download all icons** | Progress line "Downloading icons… n/m"; final line "Icon download finished: m/m[, k failed]"                                                                                                          |        |
| GR-4  | Browse offline after download-all                                    | Tiles still render — icons served from `icon-cache` in the userData folder (one `.png` per item, filenames are the flattened DE asset path like `Lotus_Interface_Icons_StoreIcons_Warframes_Ash.png`) |        |
| GR-5  | Offline BEFORE downloading (or blocked CDN)                          | Failed icons fall back to a letter tile (capital first letter); no broken-image icon, no layout shift                                                                                                 |        |
| GR-6  | Settings → Item icons → **Clear cache**                              | `icon-cache` folder is gone; tiles re-fetch on demand (letter tile while offline)                                                                                                                     |        |
| GR-7  | Weapons view, scroll ~580 cards to the bottom and back               | Smooth; no blank bands; only visible tiles are in the DOM (devtools: card count stays small)                                                                                                          |        |
| GR-8  | Hover a card → pin button (☆) appears top-right; click it            | Pinned (★); pinned items sort to the top of the grid; survives restart                                                                                                                                |        |
| GR-9  | Window ≥1280px: click a card                                         | A centered popup opens over a dimmed backdrop with the item detail; the grid behind is untouched                                                                                                      |        |
| GR-10 | Dismiss the popup                                                    | Esc, a click on the backdrop, or the Close button closes it; clicking inside the panel never closes it                                                                                                |        |
| GR-11 | Toolbar chips All / Missing / Parts / Unmastered / Mastered          | Each chip carries a live count; counts update after import, exclude, or a new inventory                                                                                                               |        |
| GR-12 | Card corner stat                                                     | Multi-part partials show `owned/total` parts; built-but-unmastered show the level; mastered shows a full rank bar                                                                                     |        |
| GR-13 | Popup ⓘ buttons (item + each unowned part)                           | Clicking ⓘ expands a “Where to farm — <name>” list (place, rotation, chance, relic); clicking ⓘ again collapses it; parts already owned have no ⓘ                                                     |        |
| GR-14 | Relic popup ⓘ                                                        | Expands the missions that relic drops (rotation + chance); a vaulted table shows “Not currently dropping from any mission — this relic is vaulted.”                                                   |        |
| GR-15 | Glance at the Warframes/Weapons grid (rings on by default)           | Every card has a colored ring: green = mastered, yellow = blueprint/parts owned but not finished, red = blueprint missing; matches the stage badge on the card                                        |        |
| GR-16 | Settings → Item status rings → **Off**, revisit the grids, restart   | Rings disappear everywhere; setting survives a restart; **On** brings them back                                                                                                                       |        |
| GR-17 | Settings → Item status rings → Color-blind palette **On**, grids     | Mastered cards are **blue** (not green), missing cards are **orange** (not red); yellow (owned-but-unfinished) is unchanged; both toggles survive a restart                                           |        |
| GR-18 | Rings toggled **Off**                                                | The color-blind palette switch is disabled (no visible effect while rings are hidden)                                                                                                                 |        |
| GR-19 | Mastered cards (any ring setting, any palette)                       | A small DE "completed" icon sits in the top-left of the tile art; non-mastered cards never show it — mastery is readable without relying on color                                                     |        |
| GR-20 | Scroll to the very top, bottom, left and right edges of any grid     | Status rings on edge cards are fully visible — the scroll zone has a small padding so no ring is ever clipped                                                                                         |        |

## 4. Dashboard

| ID     | Step                                                                           | Expected                                                                                                                                                                                                                                      | Result |
| ------ | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| DASH-1 | Headline % and counts                                                          | Matches the Warframes/Weapons header percents (same snapshot); the headline card shows a full-width completion bar filled to that %                                                                                                           |        |
| DASH-2 | Category cards (Warframe / Primary / Secondary / …)                            | Each category is an icon card (letter tile) showing `X/Y · N%`, a bar whose width matches the number, and a `prime x/y` line where the category has primes; percentages match the respective views (see §12 for the drill-through click test) |        |
| DASH-3 | "Next easiest targets"                                                         | Only missing/partial items; plausible ranking (fewer/cheaper parts first)                                                                                                                                                                     |        |
| DASH-4 | After pinning an item in LIST-7                                                | Appears in "Pinned targets" on Dashboard                                                                                                                                                                                                      |        |
| DASH-5 | Import `snapshot-sample.json`, compare Dashboard %, then import the other file | % changes immediately without restart                                                                                                                                                                                                         |        |
| DASH-6 | Warframes / Weapons sub-bars under the headline                                | Each shows `mastered/total · %` and a bar width matching the %; percentages match the respective views' "x/y mastered" headers                                                                                                                |        |
| DASH-7 | Pinned targets with a mix of pins                                              | Starred items grouped under Warframes / Weapons (/ Other); each row shows progress: `1/3 parts`, `Lv 7/30`, `Mastered · Lv 30` or "Not started" with a matching mini bar                                                                      |        |

## 5. Relics view

| ID     | Step                                                                  | Expected                                                                                                                                                                              | Result |
| ------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| REL-1  | Open Relics with no inventory                                         | Full catalog (~800 rows) still lists every table and its rewards; owned counts blank/zero; header notes no inventory                                                                  |        |
| REL-2  | Open Relics with the test inventory loaded                            | Tier colors run Lith→Vanguard correctly; owned relics show `E`/`I`/`F`/`R` counts (fixture has Axi A1 projections — that row should show owned copies)                                |        |
| REL-3  | Filter **Still needed**                                               | Only tables whose reward pool contains a part you don't own (or isn't yet mastered); sorted by count of missing rewards — top rows have the most                                      |        |
| REL-4  | Filters **Owned** / **Not owned**                                     | Partition by whether you hold any copy of the table                                                                                                                                   |        |
| REL-5  | Search "Axi A1" → then search a reward name ("Trinity Prime Systems") | ID search and reward-name search both hit the same row; empty query restores                                                                                                          |        |
| REL-6  | Scroll the ~800-tile grid fast                                        | Windowed: smooth, no blank bands; only visible tiles in the DOM                                                                                                                       |        |
| REL-7  | Cross-check one relic row against the wiki                            | The listed "still needed" rewards are actually in that table's drop pool, and everything already owned/mastered is absent from the list                                               |        |
| REL-8  | Click a relic tile                                                    | Popup opens: owned states header, full "still needed" list (rarity + Intact odds), Close/Esc/backdrop dismiss it                                                                      |        |
| REL-9  | Popup ⓘ "Where to find" button                                        | Expands the mission rows for that relic (place, rotation, chance); a vaulted table instead says it is not currently dropping                                                          |        |
| REL-10 | Tile look (grid switch)                                               | Tile art = table id ("A1") in the tier color with the tier name top-left; gold corner number = rewards still needed; owned tiles accent-bordered, unowned+nothing-needed tiles dimmed |        |

## 6. Inventory file flows (dialogs — not unit-testable)

| ID    | Step                                                                                                | Expected                                                                                                                                                                                                                             | Result |
| ----- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| INV-1 | Import → native file dialog opens with sensible default folder/filter; pick `inventory-sample.json` | Status line "N items, updated …"; status bar updates; import works while Dashboard empty → fills it                                                                                                                                  |        |
| INV-2 | Import dialog → Cancel                                                                              | Status "Import canceled."; previously loaded inventory stays intact                                                                                                                                                                  |        |
| INV-3 | Import the bad file (text renamed `.json`)                                                          | Clear failure — old inventory kept, no crash; status shows the error                                                                                                                                                                 |        |
| INV-4 | Import an AlecaFrame `lastData.dat`                                                                 | Works if the file is valid (counts shown); otherwise graceful error                                                                                                                                                                  |        |
| INV-5 | **Export snapshot…** → save dialog → pick a folder                                                  | "Exported N items to <path>" line; file exists and is JSON                                                                                                                                                                           |        |
| INV-6 | Restart app                                                                                         | Previously loaded inventory restores automatically ("N items" at boot, no import needed)                                                                                                                                             |        |
| INV-7 | Re-import the exported snapshot (INV-5's file)                                                      | Counts identical to before export; pins/exclusions also survive                                                                                                                                                                      |        |
| INV-8 | Export dialog → Cancel                                                                              | "Export canceled."; nothing written                                                                                                                                                                                                  |        |
| INV-9 | Settings → Inventory → **Clear cache** (with an inventory loaded)                                   | Status "No inventory loaded."; dashboard/checklist/relics fall back to their empty states at once; `inventory.json` is gone from the data folder; settings, consent and pins survive; button disables itself while nothing is loaded |        |

## 7. Live game acquisition — the part unit tests fake

### 7.1 Consent gate

| ID     | Step                                                                       | Expected                                                                                                                                                                                  | Result |
| ------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| CONS-1 | Fresh profile → Settings → **Refresh from game**                           | Consent box appears **before** any process access; wording mentions EULA risk and that only the auth string is read                                                                       |        |
| CONS-2 | Click "Not now"                                                            | Box closes, no scan happens, consent stays "not granted"                                                                                                                                  |        |
| CONS-3 | Click "I understand, allow memory scan" (game running)                     | Consent persisted; refresh runs immediately without re-asking                                                                                                                             |        |
| CONS-4 | Settings → consent state                                                   | Shows "Memory scan consent: granted" + **Revoke**. After Revoke, Refresh re-asks; app restart still asks                                                                                  |        |
| CONS-5 | Fresh profile → Settings → Auto-refresh → pick **5 min**                   | The consent box opens **right there in the Auto-refresh card** (not only via Inventory → Refresh from game); while consent is missing the card shows a paused warning + **Grant consent** |        |
| CONS-6 | Click **Grant consent** → "I understand, allow memory scan" (game running) | Consent granted, paused warning gone, **Sync now** appears, inventory fetches immediately — the schedule is armed without another restart                                                 |        |

### 7.2 Memory scan + inventory fetch

| ID     | Step                                                                                                                   | Expected                                                                                                                                           | Result |
| ------ | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| SCAN-1 | In a relay orbiter, Refresh from game                                                                                  | Success within a few seconds; N items matches roughly your account (compare a few known weapons/frames in the lists); status bar timestamp updates |        |
| SCAN-2 | Click Refresh again immediately                                                                                        | Much faster (cached auth string, no second memory pass); same result                                                                               |        |
| SCAN-3 | Quit Warframe fully, then Refresh                                                                                      | Error "Warframe is not running" — clean error, no crash, old inventory kept                                                                        |        |
| SCAN-4 | Unplug network / offline, Refresh with game running                                                                    | Failure reported (fetch error), app stays responsive, old data kept                                                                                |        |
| SCAN-5 | Spot-check data accuracy: 3 items' owned parts + levels vs the in-game Foundry/Market                                  | Matches the game                                                                                                                                   |        |
| SCAN-6 | Data hot-fix path: edit `resources/scan-profiles.json` (e.g. break a pattern), restart, Refresh; then restore the file | Broken profile still scans (builtin fallback); no crash either way                                                                                 |        |

### 7.3 Auto-refresh timer

| ID      | Step                                                                            | Expected                                                                                                                            | Result |
| ------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------ |
| TIMER-1 | Consent granted, game running, pick **5 min**                                   | About 5 min later the inventory timestamp updates by itself (watch status bar)                                                      |        |
| TIMER-2 | Pick **Off**                                                                    | No further automatic updates                                                                                                        |        |
| TIMER-3 | Pick 5 min, close the game, wait 5 min                                          | Tick fails quietly (error status), schedule survives: reopen the game → next tick refreshes again                                   |        |
| TIMER-4 | Consent granted + interval on → click **Sync now**                              | Inventory refreshes immediately (status-bar timestamp updates) — the whole scan→fetch→store path without waiting for a tick         |        |
| TIMER-5 | Consent granted + interval on, Warframe already logged in → **restart the app** | Inventory fetches at startup (within a few seconds of launch) — not after the first interval tick and without a fresh in-game login |        |
| TIMER-6 | Interval **Off** + consent granted, restart with the game running               | No startup fetch (Off means don't touch the game automatically); the last snapshot still restores from disk                         |        |

### 7.4 Login auto-refresh (M6.2 — EE.log watcher)

| ID   | Step                                                                                          | Expected                                                                                                                                                              | Result |
| ---- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| EE-1 | Start the app **while Warframe is already logged in**, consent granted, auto-refresh **Off**  | No refresh fires at startup despite the login line already sitting in EE.log                                                                                          |        |
| EE-2 | Restart Warframe (or sign out/in). Watch the app within ~2 s of landing in the orbiter        | Inventory refreshes by itself — status bar timestamp updates without clicking anything                                                                                |        |
| EE-3 | Trigger the login line twice quickly (reconnect / relaunch within 30 s)                       | Only **one** refresh fires (30 s dedupe)                                                                                                                              |        |
| EE-4 | Settings → Revoke consent, then log in again                                                  | No watcher refresh (consent gates it)                                                                                                                                 |        |
| EE-5 | Linux (Steam/Proton)                                                                          | Watcher finds `%LOCALAPPDATA%`-equivalent `~/.local/share/Steam/steamapps/compatdata/230410/pfx/drive_c/users/steamuser/AppData/Local/Warframe/EE.log` and EE-2 works |        |
| EE-6 | Custom launcher (Heroic/Lutris): set env `WFC_EE_LOG` to that prefix's `EE.log`, relaunch app | EE-2 works with the override                                                                                                                                          |        |
| EE-7 | Windows: verify against `%LOCALAPPDATA%\Warframe\EE.log` default                              | EE-2 works with no env var                                                                                                                                            |        |

### 7.5 Relic-picker overlay (M6.3 — "what do I still need" popup)

| ID    | Step                                                                                               | Expected                                                                                                                                                                                       | Result |
| ----- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| OV-1  | Consent granted, overlay toggle On (Settings → Relic helper overlay), start a Void Fissure mission | Nothing pops yet — the overlay waits for the picker screen, not the mission                                                                                                                    |        |
| OV-2  | On the mission selection screen open the **relic picker** (choose relics)                          | Within ~1 s a small frameless window appears top-right: "Relic helper — Lith/Meso/Neo/Axi/Requiem fissure" matching the mission's tier, listing only relics that still drop something you need |        |
| OV-3  | Inspect rows while the picker is open                                                              | Rows show tier-colored relic ids + owned E/I/F/R counts + the still-needed rewards. Never shows prices. Search box filters as you type, list is scrollable                                     |        |
| OV-4  | Close the picker (back out)                                                                        | Overlay hides within ~1 s. Reopen the picker: it reappears (fresh filter)                                                                                                                      |        |
| OV-5  | Run any **non-void** mission, open the orbiter's relic projection screen                           | Overlay appears with "tier unknown" and lists needed relics of every era                                                                                                                       |        |
| OV-6  | Sit in the picker for 2+ minutes without closing it                                                | Overlay auto-hides after ~2 min (safety net); opening the picker again brings it back                                                                                                          |        |
| OV-7  | Settings → toggle overlay **Off**, reopen the picker                                               | No overlay window at all. Toggle On again → back to normal                                                                                                                                     |        |
| OV-8  | Revoke consent (or never grant it), open the picker                                                | No overlay (it rides the same EE.log watcher that consent gates)                                                                                                                               |        |
| OV-9  | Overlay visible, then Alt+Tab to the desktop / other windows                                       | Overlay stays on top, never steals focus from the game, doesn't appear in the taskbar                                                                                                          |        |
| OV-10 | Overlay visible, inventory refresh happens (e.g. login auto-refresh) while picker stays open       | Next picker open shows updated ownership data (list refetches on every open)                                                                                                                   |        |

## 8. Bundled data & settings persistence

| ID      | Step                                                | Expected                                                                                                                                                                                                                                     | Result |
| ------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| DATA-1  | Settings → Bundled data line                        | Reads like "App vX.Y.Z. Item database: 761 items, built … Drop rows: 33853. Relic tables: 800." (numbers ≥ non-zero)                                                                                                                         |        |
| DATA-2  | Refresh interval: click 5/10/30/60/Off, restart app | Last choice restored after restart                                                                                                                                                                                                           |        |
| DATA-3  | Kill the app mid-session (Task Manager), relaunch   | No corrupt-state crash; last snapshot + settings survive                                                                                                                                                                                     |        |
| ABOUT-1 | ⓘ beside the cog → About dialog                     | Shows "Cephalon Menrva vX.Y.Z", WFHelper link (opens github.com in the system browser), the Digital Extremes disclaimer, and expandable MIT + SIL OFL font license texts; closes via Close, backdrop or Escape. Settings shows no About card |        |

## 9. Packaged artifacts (full pass before every release)

| ID    | Step                                                                                                       | Expected                                                                                                             | Result |
| ----- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------ |
| PKG-1 | Windows portable `.exe` — first run from a fresh folder                                                    | App boots, everything in §1 works; no install admin rights needed                                                    |        |
| PKG-2 | NSIS `Setup…exe` install → run → uninstall                                                                 | Installs cleanly (SmartScreen warning is expected: unsigned), uninstall removes program files but **keeps** app data |        |
| PKG-3 | Reinstall over old version                                                                                 | Existing inventory/settings/pins survive the upgrade                                                                 |        |
| PKG-4 | AppImage on Ubuntu 24.04 with `libfuse2` installed                                                         | Runs directly, docks, icons fine                                                                                     |        |
| PKG-5 | AppImage without libfuse2                                                                                  | Fails with a clear message **or** instructs `--appimage-extract-and-run` (documented in README)                      |        |
| PKG-6 | On Linux with game running under Proton: run the AppImage with `--appimage-extract-and-run` and try SCAN-1 | If ptrace is blocked, README fix applies: `sudo sysctl kernel.yama.ptrace_scope=0` → scan works                      |        |
| PKG-7 | Packaged app full smoke: import fixture → Dashboard %, browse 200 rows, switch 2 themes, quit              | All snappy; no dev tools required; memory doesn't balloon after long listing scrolls                                 |        |

### 9.1 Auto-update (M6.4)

Needs a packaged build. To test the happy path, point `build.publish` in
`package.json` at a throwaway GitHub repo with a release whose version is
higher than the installed one.

| ID   | Step                                                            | Expected                                                                                                   | Result |
| ---- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------ |
| UP-1 | Start a packaged build with no newer release                    | ~8 s after boot nothing visibly changes; Settings → Updates reads "You are on the latest version (x.y.z)." |        |
| UP-2 | Settings → Updates → "Check for updates" (newer release exists) | Status line shows "Update available: x.y.z" and a **Download update** button appears.                      |        |
| UP-3 | Click "Download update"                                         | Line switches to "Downloading x.y.z… N%" and counts up; nothing ever downloads silently on its own.        |        |
| UP-4 | Download finishes                                               | Line shows "x.y.z downloaded — restart to apply." and **Restart to update** appears.                       |        |
| UP-5 | Click "Restart to update"                                       | App quits, the installer runs, and after setup the app opens on the new version (Settings bottom line).    |        |
| UP-6 | No network at check time                                        | "Update check failed: …" line; the app itself keeps working normally; a later manual check can succeed.    |        |
| UP-7 | Portable `.exe` → Settings → Updates → Check                    | Error line (portable builds carry no update metadata) — no crash.                                          |        |
| UP-8 | `npm run dev` → Settings → Updates → Check                      | "Update check failed: Auto-update is only available in packaged builds." — no network traffic.             |        |

## 10. Crafting-ingredient warnings (M6.8)

Weapons other weapons consume as building materials carry a **!** badge
until their consumers are mastered. Source of truth: the wiki guide page,
with a bundled WFCD-derived fallback.

| ID   | Step                                                                                                           | Expected                                                                                        | Result |
| ---- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------ |
| CG-1 | Boot the app online, open Weapons, search "Cernos" (nothing mastered)                                          | Cernos card shows an orange **!** badge (Mutalist Cernos is unmastered).                        |        |
| CG-2 | Click the Cernos card                                                                                          | Popup section "Used as crafting ingredient" lists Mutalist Cernos with its stage badge.         |        |
| CG-3 | Master Mutalist Cernos in-game (or temporarily raise its level in the data folder's `inventory.json`), restart | Cernos badge is gone; Proboscis Cernos now shows its own **!** (it consumes Mutalist Cernos).   |        |
| CG-4 | Exclude an ingredient's consumer (e.g. Mutalist Cernos) via the popup, restart                                 | The excluded consumer no longer blocks — Cernos badge stays hidden if it was the only consumer. |        |
| CG-5 | Boot with no network (`WFC_CRAFTING_WIKI=http://127.0.0.1:9/raw npm run dev`)                                  | App starts normally; badges still appear from the bundled dataset; no crash, no stuck loading.  |        |
| CG-6 | Search a weapon that is nobody's ingredient (e.g. "Ignis")                                                     | No badge, and the popup shows no "Used as crafting ingredient" section.                         |        |

## 11. Polish / feel checks (report as observations)

- Search inputs don't cause visible jank on the weapons list while typing.
- Stage badges and relic tier colors are distinguishable in each theme.
- Tooltips/hover states respond; buttons never overlap at any window size.
- Long item names ("…Prime") truncate, not wrap the grid.
- App start to usable Dashboard < ~3 s on packaged Windows build.
- CPU while idle (game not running, watcher idle) ≈ negligible; EE.log polling must not spin a core.

---

## 12. P3 — Dashboard category cards & Parts view (tick each after running)

Load the test inventory first (Settings → Import → `inventory-sample.json`)
so owned/missing states are non-trivial.

- [ ] **12.1 Card drill-through — Warframes.** Dashboard → click the
      **Warframe** category card → the Warframes view opens (grid visible).
- [ ] **12.2 Card drill-through — weapon category.** Dashboard → click e.g.
      the **Primary** card → the Weapons view opens with heading `Weapons /
Primary` and the Primary chip active.
- [ ] **12.3 Parts view loads.** Sidebar **Parts** (between Weapons and
      Relics) opens a grid of every distinct blueprint part **and crafting
      material** in the checklist, sorted by name; header reads
      `N blueprints · M materials · K not owned`; each tile shows icon art
      (or letter-tile fallback offline), a ✔/✘ owned mark, and
      `n item(s)` needing it.
- [ ] **12.4 Parts search — by part name.** Type "Ash Prime Chassis" → grid
      narrows to that part; clear → full grid returns; gibberish → "No parts
      match."
- [ ] **12.5 Parts search — by item name.** Type an item name (e.g. "Bo") →
      the blueprints that item's variants need appear ("which weapons need this
      blueprint?").
- [ ] **12.6 Parts filters.** **Missing** chip (with count) shows only
      unowned parts and materials; **All** restores; counts update after an
      inventory change.
- [ ] **12.7 Part → farm locations.** Click a part tile → "Needed by" panel
      lists the consuming items; click one → the detail popup opens; expand a
      part's ⓘ there → ranked "Where to farm" rows (mission, rotation, chance).
- [ ] **12.8 Parts selection cleanup.** Click the selected tile again (or the
      panel's Close) → panel disappears; switching views and back leaves no
      stale selection; no console errors in devtools.
- [ ] **12.9 Materials chips + lookup.** **Materials** chip lists only
      ingredients (search e.g. "Orokin Cell" → the resource tile with its
      consumer count); **Parts** chip lists only blueprints; clicking a
      material tile → "Needed by" panel lists the items whose blueprints
      consume it (an item's own blueprint never appears as its material).

## Bug reporting

For every **F**: file an issue with —

1. App version (Settings bottom line) + artifact used (portable/setup/AppImage/dev).
2. OS + version, and whether the game was running.
3. Steps, expected vs actual, screenshot/screen recording.
4. A copy of the app data folder (`%APPDATA%\Cephalon Menrva` or
   `~/.config/Cephalon Menrva`) — especially `inventory.json`,
   `settings.json`, `completion-overrides.json`.
5. For scan/watcher failures: the game's own `EE.log` tail around the time of
   the test.

Priority order for a regression pass: **SHELL-1/2/3 → INV-1 → DASH-1 → SCAN-1
→ EE-2 → PKG-1..3**. Everything else is full-pass depth.
