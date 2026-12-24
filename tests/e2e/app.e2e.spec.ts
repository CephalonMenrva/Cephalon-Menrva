// End-to-end boot check (SPEC 9 M5.3): the built app launches, loads a
// pre-seeded inventory snapshot, and renders the real completion checklist.

import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from "@playwright/test";
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import electronPath from "electron";

const ROOT = path.join(__dirname, "..", "..");

// Item-count assertions derive from the bundled DB instead of a hardcoded
// pin: a WF data-package bump + `npm run db:build` changes the entry count,
// and a stale pin used to break CI (see docs/wfDataBump.md). This reads the
// same file the app loads in a dev checkout (main/data/service.ts), so the
// spec and the app can never disagree; what the assertion still guards is
// the wiring — the "data:" segment once rendered hardcoded "not loaded"
// while the DB was loaded.
const itemDb = JSON.parse(readFileSync(path.join(ROOT, "resources", "item-db.json"), "utf8"));
const DB_ITEM_COUNT_TEXT = `${itemDb.entries.length} items`;

/**
 * The main app window. The overlay window is prewarmed (created hidden) at
 * startup, so `firstWindow()` may return *it* instead — a race that broke
 * every spec once the overlay existed before the main window finished
 * loading. The overlay is the only page loaded with `?overlay=1`, which
 * makes selecting the main window deterministic.
 */
async function mainPage(app: ElectronApplication): Promise<Page> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    const main = app
      .context()
      .pages()
      .find((p) => p.url().includes("index.html") && !p.url().includes("overlay=1"));
    if (main) return main;
    if (Date.now() > deadline) throw new Error("main window never loaded");
    await new Promise((r) => setTimeout(r, 50));
  }
}

test("boot -> seeded inventory -> dashboard, warframes, settings", async () => {
  const userData = mkdtempSync(path.join(os.tmpdir(), "wfc-e2e-"));
  cpSync(
    path.join(ROOT, "tests", "fixtures", "inventory", "snapshot-sample.json"),
    path.join(userData, "inventory.json"),
  );
  // First-run welcome gate answered: the popup would otherwise cover the app.
  writeFileSync(path.join(userData, "settings.json"), JSON.stringify({ welcomeAsked: true }));

  const app = await electron.launch({
    cwd: ROOT,
    executablePath: electronPath,
    args: [".", `--user-data-dir=${userData}`],
    // Point all three icon sources (browse.wf mirror, DE content fallback,
    // wiki images) and the crafting-usage wiki at dead ports: tiles must fall
    // back to letter art and usage to the bundled WFCD data deterministically,
    // with or without network (UI plan M6.5e / M6.8).
    env: {
      ...process.env,
      WFC_ICON_BASE: "http://127.0.0.1:9/",
      WFC_ICON_FALLBACK_BASE: "http://127.0.0.1:9/",
      WFC_ICON_WIKI_BASE: "http://127.0.0.1:9/",
      WFC_CRAFTING_WIKI: "http://127.0.0.1:9/raw",
    },
  });
  const pageErrors: string[] = [];
  try {
    const page = await mainPage(app);
    page.on("pageerror", (e) => pageErrors.push(e.message));

    // Shell mounted with the bridge alive.
    await expect(page.getByTestId("sidebar")).toBeVisible();
    await expect(page.getByTestId("nav-warframes")).toBeVisible();

    // Status bar reports the real bundled-DB state (regression: the "data:"
    // segment used to be hardcoded "not loaded" while the DB was loaded).
    // featuresToAdd.md #4: the segment split into per-source lines — the
    // items segment carries the count.
    await expect(page.getByTestId("status-items")).toContainText(String(itemDb.entries.length));

    // Seeded snapshot -> dashboard headline.
    await expect(page.getByTestId("dashboard-percent")).toBeVisible();
    await expect(page.getByTestId("dashboard-bar-fill")).toBeVisible();
    await expect(page.getByTestId("subbar-warframes")).toContainText("Warframes");
    await expect(page.getByTestId("subbar-weapons")).toContainText("Weapons");
    // P2: headline prime rollup + per-category prime annotation.
    // featuresToAdd.md #8: the rollup carries a bar (attached, not
    // "visible": the fixture is 0/1 mastered, so the fill is 0% wide —
    // the width math is unit-tested in dashboardView.test.tsx).
    await expect(page.getByTestId("dashboard-prime")).toContainText("mastered");
    await expect(page.getByTestId("dashboard-prime-fill")).toBeAttached();
    await expect(page.getByTestId("category-prime-warframe")).toContainText("prime ");

    // Real checklist card for the fixture warframe, mastered (M6.5 grid).
    await page.getByTestId("nav-warframes").click();
    const ash = "/Lotus/Powersuits/Ninja/Ninja";
    const ashRow = page.getByTestId(`warframes-${ash}`);
    await expect(ashRow).toBeVisible();
    await expect(ashRow).toContainText("Ash");
    await expect(ashRow).toContainText("Mastered");
    await expect(ashRow).toHaveClass(/ring-success/); // status ring (on by default)
    await expect(page.getByTestId(`mastered-${ash}`)).toBeVisible(); // DE completed icon

    // Grid container, letter-tile fallback (icon fetch fails by design),
    // live chip counts, and the click -> detail modal flow.
    await expect(page.getByTestId("warframes-grid")).toBeVisible();
    await expect(page.getByTestId(`tile-${ash}`)).toHaveText("A");
    await expect(page.getByTestId("warframes-count-mastered")).toBeVisible();
    await page.getByTestId(`select-${ash}`).click();
    await expect(page.getByTestId(`item-detail-${ash}`)).toBeVisible();
    // Mastered rows hide the foundry list even when the DB has recipe data.
    await expect(page.getByTestId(`craft-requires-${ash}`)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId(`item-detail-${ash}`)).toHaveCount(0);

    // P2: prime/non-prime chips are toggles (no All button); their counts
    // sum to the stage chip total. Prime details add a badge + have/needed
    // foundry grid.
    const warframesTotal = await page.getByTestId("warframes-count-all").textContent();
    const primeCount = Number(await page.getByTestId("warframes-prime-count-prime").textContent());
    const nonPrimeCount = Number(
      await page.getByTestId("warframes-prime-count-non-prime").textContent(),
    );
    expect(primeCount + nonPrimeCount).toBe(Number(warframesTotal));
    await page.getByTestId("warframes-prime-prime").click();
    await expect(page.getByTestId(`warframes-${ash}`)).toHaveCount(0);
    const ashPrime = "/Lotus/Powersuits/Ninja/AshPrime";
    await expect(page.getByTestId(`warframes-${ashPrime}`)).toBeVisible();
    await page.getByTestId(`select-${ashPrime}`).click();
    await expect(page.getByTestId(`prime-badge-${ashPrime}`)).toHaveText("Prime");
    await expect(page.getByTestId(`parts-grid-${ashPrime}`)).toBeVisible();
    await expect(page.getByTestId(`craft-requires-${ashPrime}`)).toContainText("Ferrite");
    await expect(page.locator('[data-testid^="craft-count-"]').first()).toHaveText(/\d+\/\d+/);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId(`item-detail-${ashPrime}`)).toHaveCount(0);
    // clicking the active chip toggles the filter off (replaces the old All chip)
    await page.getByTestId("warframes-prime-prime").click();
    await expect(page.getByTestId(`warframes-${ash}`)).toBeVisible();

    // featuresToAdd: "Hide owned" checkbox drops mastered/built rows.
    await page.getByTestId("warframes-hide-owned").check();
    await expect(page.getByTestId(`warframes-${ash}`)).toHaveCount(0); // Ash is mastered
    await expect(page.getByTestId(`warframes-${ashPrime}`)).toBeVisible();
    await page.getByTestId("warframes-hide-owned").uncheck();
    await expect(page.getByTestId(`warframes-${ash}`)).toBeVisible();

    // Pin flow: marking a card must surface it as a full card under the
    // dashboard's "Pinned targets" section (regression: a user reported
    // pins marking but not showing on the dashboard).
    await page.getByTestId(`pin-${ash}`).click();
    await expect(page.getByTestId(`pin-${ash}`)).toHaveText("★");
    await page.getByTestId("nav-dashboard").click();
    await expect(page.getByTestId("pinned-group-warframes")).toBeVisible();
    await expect(page.getByTestId(`pinnedcard-${ash}`)).toContainText("Ash");
    await expect(page.getByTestId(`mastered-${ash}`)).toBeVisible(); // completion art on the tile
    // The pinned card opens the same detail popup as the checklist grids.
    await page.getByTestId(`select-${ash}`).click();
    await expect(page.getByTestId(`item-detail-${ash}`)).toBeVisible();
    await page.getByTestId(`detail-close-${ash}`).click();
    await expect(page.getByTestId(`item-detail-${ash}`)).toHaveCount(0);
    // Unpin straight from the dashboard card: the section empties out.
    await page.getByTestId(`pin-${ash}`).click();
    await expect(page.getByTestId("pinned-group-warframes")).toHaveCount(0);

    // P3: dashboard category cards drill into the matching view.
    await page.getByTestId("category-card-primary").click();
    await expect(page.getByTestId("weapons-heading")).toContainText("Primary");
    await page.getByTestId("nav-dashboard").click();
    await page.getByTestId("category-card-warframe").click();
    await expect(page.getByTestId("warframes-grid")).toBeVisible();

    // P3: the parts browser searches every blueprint part (and the items
    // that need them). The snapshot owns Ash's chassis but not Ash Prime's.
    await page.getByTestId("nav-parts").click();
    await expect(page.getByTestId("parts-grid")).toBeVisible();
    await expect(page.getByTestId("parts-summary")).toContainText("blueprints");
    const ashChassis = "/Lotus/Types/Recipes/WarframeRecipes/AshChassisComponent";
    const apChassis = "/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisComponent";
    await expect(page.getByTestId(`parts-${ashChassis}`)).toContainText("✔");
    await page.getByTestId("parts-search").fill("Ash Prime Chassis");
    await expect(page.getByTestId(`parts-${apChassis}`)).toContainText("✘");
    await page.getByTestId(`parts-${apChassis}`).click();
    await expect(page.getByTestId(`needed-by-${apChassis}`)).toContainText("Ash Prime");
    await page.getByTestId(`consumer-${ashPrime}`).click();
    await expect(page.getByTestId(`item-detail-${ashPrime}`)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId(`item-detail-${ashPrime}`)).toHaveCount(0);
    // Missing-only hides the part the snapshot already owns.
    await page.getByTestId("parts-search").fill("");
    await page.getByTestId("parts-filter-missing").click();
    await expect(page.getByTestId(`parts-${ashChassis}`)).toHaveCount(0);
    await expect(page.getByTestId(`parts-${apChassis}`)).toBeVisible();
    await expect(page.getByTestId("pinnedcard-warframes")).toHaveCount(0);

    // Weapons view: sidebar category split drills the grid into one category.
    await page.getByTestId("nav-weapons").click();
    await expect(page.getByTestId("weapon-categories")).toBeVisible();
    const amesha = "/Lotus/Powersuits/Archwing/SupportJetPack/SupportJetPack";
    await page.getByTestId("weapon-cat-archwing").click();
    await expect(page.getByTestId("weapons-heading")).toContainText("Archwing");
    await expect(page.getByTestId(`weapons-${amesha}`)).toBeVisible();
    await expect(page.getByTestId("weapons-count-all")).toHaveText("33"); // archwing only
    await page.getByTestId("nav-weapons").click(); // back to all categories
    await expect(page.getByTestId("weapons-heading")).not.toContainText("Archwing");
    await page.getByTestId("weapons-search").fill("Ignis"); // windowing-safe: 2 matches
    const ignis = "/Lotus/Weapons/ClanTech/Chemical/FlameThrower";
    await expect(page.getByTestId(`weapons-${ignis}`)).toBeVisible();
    await expect(page.getByTestId(`crafting-warn-${ignis}`)).toHaveCount(0); // not an ingredient

    // M6.8 crafting-ingredient warnings: the dead-port wiki forces the bundled
    // fallback, and the fixture masters nothing but Ash, so ingredient weapons
    // warn (Cernos -> Mutalist Cernos; Mutalist Cernos -> Proboscis Cernos).
    const cernos = "/Lotus/Weapons/Tenno/Bows/AntlerBow/AntlerBow";
    const infCernos = "/Lotus/Weapons/Infested/Bow/InfCernosBow/InfCernos";
    await page.getByTestId("weapons-search").fill("Cernos");
    await expect(page.getByTestId(`crafting-warn-${cernos}`)).toBeVisible();
    await expect(page.getByTestId(`crafting-warn-${infCernos}`)).toBeVisible();
    await page.getByTestId(`select-${cernos}`).click();
    await expect(page.getByTestId(`crafting-usage-${cernos}`)).toContainText("Mutalist Cernos");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId(`crafting-usage-${cernos}`)).toHaveCount(0);

    // Bug fix regression ("Cedo Prime doesn't show any items"): the Prime
    // weapon's blueprint key differs from the weapon ("CedoPrimeBlueprint"
    // produces "PrimeCedoWeapon"); the resultType join resolves it, so the
    // grid lists part ingredients AND the item's own blueprint (0/1 — the
    // snapshot owns none of it).
    const cedoPrime = "/Lotus/Weapons/Tenno/LongGuns/PrimeCedo/PrimeCedoWeapon";
    await page.getByTestId("weapons-search").fill("Cedo Prime");
    await expect(page.getByTestId(`weapons-${cedoPrime}`)).toBeVisible();
    await page.getByTestId(`select-${cedoPrime}`).click();
    await expect(page.getByTestId(`craft-requires-${cedoPrime}`)).toContainText(
      "Cedo Prime Receiver",
    );
    await expect(page.getByTestId(`craft-count-${cedoPrime}`)).toHaveText("0/1");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId(`item-detail-${cedoPrime}`)).toHaveCount(0);

    await page.getByTestId("weapons-search").fill("");

    // Relic grid (SPEC M6): seeded projections show their owned states.
    await page.getByTestId("nav-relics").click();
    await expect(page.getByTestId("relics-summary")).toContainText("relic tables owned");
    await expect(page.getByTestId("relics-grid")).toBeVisible();
    await page.getByTestId("relics-search").fill("Axi A1");
    await expect(page.getByTestId("relic-Axi A1")).toBeVisible();
    await expect(page.getByTestId("relic-tile-Axi A1")).toHaveText("A1");
    await expect(page.getByTestId("relic-own-Axi A1")).toContainText("E1 · I3");
    await page.getByTestId("relics-filter-needed").click();
    await expect(page.getByTestId("relic-Axi A1")).toBeVisible();

    // Popup: clicking a row opens the relic detail; ⓘ expands the missions
    // where the relic drops (Lith L8 is on the current star chart).
    await page.getByTestId("relic-Axi A1").click();
    await expect(page.getByTestId("relic-detail-Axi A1")).toBeVisible();
    await page.getByTestId("relic-detail-close-Axi A1").click();
    await expect(page.getByTestId("relic-detail-Axi A1")).toHaveCount(0);
    await page.getByTestId("relics-search").fill("Lith L8");
    await page.getByTestId("relics-filter-all").click();
    await page.getByTestId("relic-Lith L8").click();
    await page.getByTestId("relic-info-Lith L8").click();
    await expect(page.getByTestId("relic-farm-Lith L8")).toBeVisible();
    await page.getByTestId("relic-detail-close-Lith L8").click();
    await expect(page.getByTestId("relic-detail-Lith L8")).toHaveCount(0);

    // Settings shows bundled data stamp + app version.
    await page.getByTestId("nav-settings").click();
    await expect(page.getByTestId("data-status")).toContainText(DB_ITEM_COUNT_TEXT);
    await expect(page.getByTestId("data-status")).toContainText("Relic tables:");
    await expect(page.getByTestId("data-status")).toContainText("App v");

    // Updates section (M6.4): dev/E2E builds report the graceful
    // "packaged builds only" path instead of touching the network.
    await expect(page.getByTestId("update-status")).toContainText("automatically");
    await page.getByTestId("update-check").click();
    await expect(page.getByTestId("update-status")).toContainText(
      "only available in packaged builds",
    );

    // About lives in its own dialog behind the ⓘ icon beside the settings
    // cog (moved out of Settings, post-v0.3.0 user request) - and Settings
    // itself no longer carries an About card.
    await expect(page.getByTestId("about-line")).toHaveCount(0);
    await page.getByTestId("nav-about").click();
    await expect(page.getByTestId("about-dialog")).toBeVisible();
    await expect(page.getByTestId("about-line")).toContainText("Cephalon Menrva v");
    await page.getByTestId("about-close").click();
    await expect(page.getByTestId("about-dialog")).toHaveCount(0);
  } finally {
    await app.close();
    rmSync(userData, { recursive: true, force: true });
  }
  expect(pageErrors).toEqual([]);
});

// Regression (bug report 2026-12-04, "pin not showing on dashboard" x3):
// a fresh session with NO inventory must still surface pins on the
// dashboard — the section used to be trapped behind the hasInventory gate.
test("fresh session (no inventory) -> pinned card shows on the dashboard", async () => {
  const userData = mkdtempSync(path.join(os.tmpdir(), "wfc-e2e-noinv-"));
  // Deliberately no inventory.json: the app boots in the empty state.
  // First-run welcome gate answered (see the seeded-inventory test).
  writeFileSync(path.join(userData, "settings.json"), JSON.stringify({ welcomeAsked: true }));
  const app = await electron.launch({
    cwd: ROOT,
    executablePath: electronPath,
    args: [".", `--user-data-dir=${userData}`],
    env: {
      ...process.env,
      WFC_ICON_BASE: "http://127.0.0.1:9/",
      WFC_ICON_FALLBACK_BASE: "http://127.0.0.1:9/",
      WFC_ICON_WIKI_BASE: "http://127.0.0.1:9/",
      WFC_CRAFTING_WIKI: "http://127.0.0.1:9/raw",
    },
  });
  const pageErrors: string[] = [];
  try {
    const page = await mainPage(app);
    page.on("pageerror", (e) => pageErrors.push(e.message));

    // Empty state: import prompt, no completion numbers, truthful status bar
    // (the bundled DB is up even without an inventory).
    await expect(page.getByTestId("dashboard-empty")).toBeVisible();
    await expect(page.getByTestId("dashboard-percent")).toHaveCount(0);
    await expect(page.getByTestId("status-items")).toContainText(String(itemDb.entries.length));
    await expect(page.getByTestId("status-inventory")).toContainText("not connected");

    // The grids work without an inventory (all stages "missing"): pin a
    // warframe straight from the Warframes view.
    await page.getByTestId("nav-warframes").click();
    const ash = "/Lotus/Powersuits/Ninja/Ninja";
    await expect(page.getByTestId(`warframes-${ash}`)).toBeVisible();
    await page.getByTestId(`pin-${ash}`).click();

    // Dashboard shows the pin as a full card next to the import warning.
    await page.getByTestId("nav-dashboard").click();
    await expect(page.getByTestId("dashboard-empty")).toBeVisible();
    await expect(page.getByTestId("pinned-group-warframes")).toBeVisible();
    await expect(page.getByTestId(`pinnedcard-${ash}`)).toContainText("Ash");

    // Unpinning from the dashboard works too; the section empties out.
    await page.getByTestId(`pin-${ash}`).click();
    await expect(page.getByTestId("pinned-group-warframes")).toHaveCount(0);
  } finally {
    await app.close();
    rmSync(userData, { recursive: true, force: true });
  }
  expect(pageErrors).toEqual([]);
});

test("relic picker overlay opens/closes from EE.log lines (M6.3)", async () => {
  const userData = mkdtempSync(path.join(os.tmpdir(), "wfc-e2e-overlay-"));
  cpSync(
    path.join(ROOT, "tests", "fixtures", "inventory", "snapshot-sample.json"),
    path.join(userData, "inventory.json"),
  );
  // consent pre-granted so the EE.log watcher arms; auto-refresh off;
  // welcome gate answered so the popup does not cover the app.
  writeFileSync(
    path.join(userData, "settings.json"),
    JSON.stringify({
      scanConsent: true,
      refreshMinutes: "off",
      relicOverlay: true,
      welcomeAsked: true,
    }),
  );
  const eeLog = path.join(userData, "EE.log");
  writeFileSync(eeLog, "Sys [Info]: boot (before watcher start)\n");

  const app = await electron.launch({
    cwd: ROOT,
    executablePath: electronPath,
    args: [".", `--user-data-dir=${userData}`],
    env: { ...process.env, WFC_EE_LOG: eeLog, WFC_CRAFTING_WIKI: "http://127.0.0.1:9/raw" },
  });
  const pageErrors: string[] = [];
  try {
    const page = await mainPage(app);
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await expect(page.getByTestId("sidebar")).toBeVisible();

    appendFileSync(eeLog, 'missionInfo: activeMissionTag = "VOIDT4"\n');
    appendFileSync(eeLog, "ThemedProjectionManager.lua: LoadingCompleteEnd\n");

    await expect.poll(() => app.context().pages().length, { timeout: 15_000 }).toBe(2); // overlay window (prewarmed hidden at startup, shown on open)
    const overlay = app
      .context()
      .pages()
      .find((p) => p !== page)!;
    overlay.on("pageerror", (e) => pageErrors.push(e.message));
    await expect(overlay.getByTestId("overlay-tier")).toContainText("Axi fissure", {
      timeout: 15_000,
    });
    await expect(overlay.getByTestId("relic-Axi A1")).toBeVisible();

    // Past the 800 ms entry-echo window, leaving the picker closes the overlay.
    await new Promise((r) => setTimeout(r, 1_200));
    appendFileSync(eeLog, "InitMapping for all devices with bindings\n");
    await expect
      .poll(
        () =>
          app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().every(
              (w) => w.getTitle() !== "Cephalon Menrva relic helper" || !w.isVisible(),
            ),
          ),
        { timeout: 15_000 },
      )
      .toBe(true);

    // 2026-12-21: pre-mission relic screens carry no mission tag at all, so
    // an open after a non-void tag clears the era and shows the manual era
    // chips; locking one narrows the list, Auto releases it again. The open
    // cooldown (3 s since the first burst) must elapse or no event fires.
    await new Promise((r) => setTimeout(r, 3_100));
    appendFileSync(eeLog, 'missionInfo: activeMissionTag = "EndOfMission"\n');
    appendFileSync(eeLog, "ThemedProjectionManager.lua: LoadingCompleteEnd\n");
    await expect(overlay.getByTestId("overlay-era-chips")).toBeVisible({ timeout: 15_000 });
    await expect(overlay.getByTestId("relic-Axi A1")).toBeVisible();
    await overlay.getByTestId("overlay-era-Neo").click();
    await expect(overlay.getByTestId("relic-Axi A1")).toBeHidden();
    await overlay.getByTestId("overlay-era-auto").click();
    await expect(overlay.getByTestId("relic-Axi A1")).toBeVisible();

    // 2026-12-21: the ✕ hides the overlay immediately, even while the picker
    // screen is still open (EE.log has no signal for Esc -> hub).
    await overlay.getByTestId("overlay-hide").click();
    await expect
      .poll(
        () =>
          app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().every(
              (w) => w.getTitle() !== "Cephalon Menrva relic helper" || !w.isVisible(),
            ),
          ),
        { timeout: 15_000 },
      )
      .toBe(true);
  } finally {
    await app.close();
    rmSync(userData, { recursive: true, force: true });
  }
  expect(pageErrors).toEqual([]);
});

// First-run gate (post-v0.4.0 polish): a completely fresh profile opens with
// the welcome popup (scan consent + color-blind palette); the answers persist
// to settings.json and the gate never shows again.
test("first run: welcome gate asks consent + color-blind and persists the answers", async () => {
  const userData = mkdtempSync(path.join(os.tmpdir(), "wfc-e2e-welcome-"));
  const app = await electron.launch({
    cwd: ROOT,
    executablePath: electronPath,
    args: [".", `--user-data-dir=${userData}`],
    env: {
      ...process.env,
      WFC_ICON_BASE: "http://127.0.0.1:9/",
      WFC_ICON_FALLBACK_BASE: "http://127.0.0.1:9/",
      WFC_ICON_WIKI_BASE: "http://127.0.0.1:9/",
    },
  });
  const pageErrors: string[] = [];
  try {
    const page = await mainPage(app);
    page.on("pageerror", (e) => pageErrors.push(e.message));

    // No settings.json -> the gate covers the app before anything else.
    await expect(page.getByTestId("welcome-dialog")).toBeVisible();
    await page.getByTestId("welcome-scan-allow").click();
    await page.getByTestId("welcome-colorblind-on").click();
    await page.getByTestId("welcome-done").click();
    // The gate closes once setSettings (and its disk write) resolves.
    await expect(page.getByTestId("welcome-dialog")).toHaveCount(0);

    // Both picks + welcomeAsked landed in the stored settings.
    const stored = JSON.parse(readFileSync(path.join(userData, "settings.json"), "utf8")) as {
      welcomeAsked?: boolean;
      scanConsent?: boolean;
      colorBlindRings?: boolean;
    };
    expect(stored.welcomeAsked).toBe(true);
    expect(stored.scanConsent).toBe(true);
    expect(stored.colorBlindRings).toBe(true);
  } finally {
    await app.close();
    rmSync(userData, { recursive: true, force: true });
  }
  expect(pageErrors).toEqual([]);
});
