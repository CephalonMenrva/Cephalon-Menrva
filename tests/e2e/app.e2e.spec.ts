// End-to-end boot check (SPEC 9 M5.3): the built app launches, loads a
// pre-seeded inventory snapshot, and renders the real completion checklist.

import { _electron as electron, expect, test } from "@playwright/test";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import electronPath from "electron";

const ROOT = path.join(__dirname, "..", "..");

test("boot -> seeded inventory -> dashboard, warframes, settings", async () => {
  const userData = mkdtempSync(path.join(os.tmpdir(), "wfc-e2e-"));
  cpSync(
    path.join(ROOT, "tests", "fixtures", "inventory", "snapshot-sample.json"),
    path.join(userData, "inventory.json"),
  );

  const app = await electron.launch({
    cwd: ROOT,
    executablePath: electronPath,
    args: [".", `--user-data-dir=${userData}`],
  });
  const pageErrors: string[] = [];
  try {
    const page = await app.firstWindow();
    page.on("pageerror", (e) => pageErrors.push(e.message));

    // Shell mounted with the bridge alive.
    await expect(page.getByTestId("sidebar")).toBeVisible();
    await expect(page.getByTestId("nav-warframes")).toBeVisible();

    // Seeded snapshot -> dashboard headline.
    await expect(page.getByTestId("dashboard-percent")).toBeVisible();

    // Real checklist row for the fixture warframe, mastered.
    await page.getByTestId("nav-warframes").click();
    const ashRow = page.getByTestId("warframes-/Lotus/Powersuits/Ninja/Ninja");
    await expect(ashRow).toBeVisible();
    await expect(ashRow).toContainText("Ash");
    await expect(ashRow).toContainText("Mastered");

    // Relic grid (SPEC M6): seeded projections show their owned states.
    await page.getByTestId("nav-relics").click();
    await expect(page.getByTestId("relics-summary")).toContainText("relic tables owned");
    await page.getByTestId("relics-search").fill("Axi A1");
    await expect(page.getByTestId("relic-Axi A1")).toBeVisible();
    await expect(page.getByTestId("relic-own-Axi A1")).toContainText("E1 · I3");
    await page.getByTestId("relics-filter-needed").click();
    await expect(page.getByTestId("relic-Axi A1")).toBeVisible();

    // Settings shows bundled data stamp + app version.
    await page.getByTestId("nav-settings").click();
    await expect(page.getByTestId("data-status")).toContainText("704 items");
    await expect(page.getByTestId("data-status")).toContainText("Relic tables:");
    await expect(page.getByTestId("data-status")).toContainText("App v");
  } finally {
    await app.close();
    rmSync(userData, { recursive: true, force: true });
  }
  expect(pageErrors).toEqual([]);
});
