/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import SettingsView from "../../src/views/SettingsView";
import type {
  AppSettings,
  DatabaseStatus,
  ExportResult,
  InventoryStatus,
  LogExportResult,
  UpdateStatus,
  WfcApi,
} from "../../shared/api";

afterEach(cleanup);

let settings: AppSettings;
let refreshQueue: InventoryStatus[];
let exportQueue: ExportResult[];
let logExportQueue: LogExportResult[];
let inventoryStatus: InventoryStatus;
let updateStatus: UpdateStatus;
const updateListeners: ((s: UpdateStatus) => void)[] = [];
let dbStatus: DatabaseStatus;
const calls: string[] = [];

function installApi() {
  settings = {
    scanConsent: false,
    refreshMinutes: 10,
    relicOverlay: true,
    relicOverlayFilter: "all",
    relicOverlayEra: "auto",
    overlayHotkey: "CommandOrControl+Alt+Space",
    backgroundOverlay: false,
    iconPrefetchAsked: false,
    welcomeAsked: false,
    gridRings: true,
    colorBlindRings: false,
  };
  refreshQueue = [];
  exportQueue = [];
  logExportQueue = [];
  inventoryStatus = { kind: "none" };
  updateStatus = { kind: "idle" };
  updateListeners.length = 0;
  dbStatus = {
    itemDb: { ready: true, builtAt: "2026-12-01T00:00:00Z", entries: 704 },
    drops: { ready: true, rows: 33853 },
    // Distinct from the item-DB stamp so the per-source lines can be
    // told apart (featuresToAdd.md #4/#7).
    relics: { ready: true, builtAt: "2026-12-02T00:00:00Z", tables: 800 },
    error: null,
  };
  const api: Partial<WfcApi> = {
    ping: async () => ({ name: "Cephalon Menrva", version: "0.1.0" }),
    getInventoryStatus: async () => inventoryStatus,
    getSettings: async () => settings,
    getDatabaseStatus: async () => dbStatus,
    exportInventory: async () => exportQueue.shift() ?? { kind: "canceled" },
    clearInventory: async () => {
      calls.push("inventory-clear");
      inventoryStatus = { kind: "none" };
      return inventoryStatus;
    },
    setSettings: async (patch) => {
      calls.push(`set:${JSON.stringify(patch)}`);
      settings = { ...settings, ...patch };
      return settings;
    },
    setOverlayHotkey: async (combo) => {
      calls.push(`hotkey:${combo}`);
      settings = { ...settings, overlayHotkey: combo };
      return { ok: true, hotkey: combo };
    },
    refreshInventory: async () => refreshQueue.shift() ?? { kind: "none" },
    showLog: async () => {
      calls.push("show-log");
    },
    exportLog: async () => {
      calls.push("export-log");
      return logExportQueue.shift() ?? { kind: "canceled" };
    },
    onInventoryStatus: () => () => {},
    prefetchIcons: async () => {
      calls.push("icons-prefetch");
    },
    clearIconCache: async () => {
      calls.push("icons-clear");
    },
    onIconPrefetchProgress: () => () => {},
    checkForUpdates: async () => {
      calls.push("update-check");
      return updateStatus;
    },
    downloadUpdate: async () => {
      calls.push("update-download");
      return updateStatus;
    },
    installUpdate: () => {
      calls.push("update-install");
    },
    getUpdateStatus: async () => updateStatus,
    onUpdateStatus: (cb) => {
      updateListeners.push(cb);
      return () => updateListeners.splice(updateListeners.indexOf(cb), 1);
    },
  };
  Object.defineProperty(window, "api", { value: api, configurable: true });
}

beforeEach(() => {
  calls.length = 0;
  installApi();
});

// 2026-12-26 redesign: Settings is five tabs; General is the default, so any
// test that touches another tab's cards has to click into the tab first.
type TabName = "general" | "inventory" | "overlay" | "items" | "support";
function openTab(name: TabName): void {
  fireEvent.click(screen.getByTestId(`settings-tab-${name}`));
}

describe("SettingsView inventory controls (M3.3)", () => {
  it("refresh without consent opens the consent gate, never scans", async () => {
    refreshQueue.push({ kind: "needs-consent" });
    render(<SettingsView />);
    openTab("inventory");
    fireEvent.click(screen.getByTestId("inventory-refresh"));
    expect(await screen.findByTestId("consent-gate")).toBeTruthy();
    expect(calls).toHaveLength(0);
    fireEvent.click(screen.getByTestId("consent-decline"));
    expect(screen.queryByTestId("consent-gate")).toBeNull();
  });

  it("accepting consent grants it and immediately retries the refresh", async () => {
    refreshQueue.push(
      { kind: "needs-consent" },
      { kind: "imported", items: 42, path: "memory-scan", at: "2026-12-03T00:00:00Z" },
    );
    render(<SettingsView />);
    openTab("inventory");
    fireEvent.click(screen.getByTestId("inventory-refresh"));
    fireEvent.click(await screen.findByTestId("consent-accept"));
    await waitFor(() => expect(calls).toContain('set:{"scanConsent":true}'));
    expect((await screen.findByTestId("inventory-status")).textContent).toContain("42 items");
  });

  it("refresh result (error) is shown in the status line", async () => {
    refreshQueue.push({ kind: "error", message: "no auth string found in game memory" });
    render(<SettingsView />);
    openTab("inventory");
    fireEvent.click(screen.getByTestId("inventory-refresh"));
    await waitFor(() =>
      expect(screen.getByTestId("inventory-status").textContent).toContain(
        "Last update failed: no auth string found in game memory",
      ),
    );
  });

  it("game-closed renders the benign copy, not a failure", async () => {
    refreshQueue.push({ kind: "game-closed" });
    render(<SettingsView />);
    openTab("inventory");
    fireEvent.click(screen.getByTestId("inventory-refresh"));
    await waitFor(() =>
      expect(screen.getByTestId("inventory-status").textContent).toContain(
        "Warframe isn't running",
      ),
    );
    expect(screen.getByTestId("inventory-status").textContent).not.toContain("failed");
  });

  it("the troubleshooting-log link asks the main process to reveal the file", async () => {
    render(<SettingsView />);
    openTab("support");
    fireEvent.click(screen.getByTestId("inventory-show-log"));
    await waitFor(() => expect(calls).toContain("show-log"));
  });

  it("the export-log button saves a copy and reports where it landed", async () => {
    logExportQueue.push({ kind: "exported", path: "C:/Users/me/Desktop/menrva-log.txt" });
    render(<SettingsView />);
    openTab("support");
    fireEvent.click(screen.getByTestId("inventory-export-log"));
    await waitFor(() =>
      expect(screen.getByTestId("log-export-result").textContent).toContain(
        "C:/Users/me/Desktop/menrva-log.txt",
      ),
    );
    expect(calls).toContain("export-log");
  });

  it("a failed or canceled log export is reported, not swallowed", async () => {
    logExportQueue.push({ kind: "error", message: "disk full" });
    render(<SettingsView />);
    openTab("support");
    fireEvent.click(screen.getByTestId("inventory-export-log"));
    await waitFor(() =>
      expect(screen.getByTestId("log-export-result").textContent).toContain(
        "Log export failed: disk full",
      ),
    );
  });

  it("clear cache wipes the snapshot; the status line follows", async () => {
    inventoryStatus = {
      kind: "imported",
      items: 8,
      path: "memory-scan",
      at: "2026-12-05T00:00:00Z",
    };
    render(<SettingsView />);
    openTab("inventory");
    fireEvent.click(await screen.findByTestId("inventory-clear"));
    await waitFor(() => expect(calls).toContain("inventory-clear"));
    expect((await screen.findByTestId("inventory-status")).textContent).toContain(
      "No inventory loaded",
    );
  });

  it("clear cache is disabled while no inventory is loaded", async () => {
    render(<SettingsView />);
    openTab("inventory");
    await waitFor(() =>
      expect(screen.getByTestId("inventory-status").textContent).toContain("No inventory"),
    );
    expect(screen.getByTestId("inventory-clear").hasAttribute("disabled")).toBe(true);
  });

  it("interval picker persists the choice; revoke drops consent", async () => {
    settings = { ...settings, scanConsent: true }; // read live
    render(<SettingsView />);
    openTab("inventory");
    await waitFor(() =>
      expect(screen.getByTestId("consent-state").textContent).toContain("granted"),
    );
    fireEvent.click(screen.getByTestId("refresh-30"));
    await waitFor(() => expect(calls).toContain('set:{"refreshMinutes":30}'));
    fireEvent.click(screen.getByTestId("consent-revoke"));
    await waitFor(() => expect(calls).toContain('set:{"scanConsent":false}'));
  });

  it("relic overlay toggle flips the setting", async () => {
    render(<SettingsView />);
    openTab("overlay");
    const toggle = await screen.findByTestId("overlay-toggle");
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    await waitFor(() => expect(calls).toContain('set:{"relicOverlay":false}'));
    expect(screen.getByTestId("overlay-toggle").textContent).toBe("Off");
  });

  it("overlay filter radio persists the choice", async () => {
    render(<SettingsView />);
    openTab("overlay");
    const all = await screen.findByTestId("overlay-filter-all");
    expect(all.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByTestId("overlay-filter-pinned-first"));
    await waitFor(() => expect(calls).toContain('set:{"relicOverlayFilter":"pinned-first"}'));
    expect(screen.getByTestId("overlay-filter-pinned-first").getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  it("the hotkey picker records a custom combo and re-syncs settings", async () => {
    settings.overlayHotkey = "CommandOrControl+Alt+Space";
    render(<SettingsView />);
    openTab("overlay");
    const custom = await screen.findByTestId("overlay-hotkey-custom");
    fireEvent.click(custom); // start recording
    await screen.findByText("Press keys… (Esc cancels)");
    fireEvent.keyDown(custom, { key: "j", ctrlKey: true, altKey: true });
    await waitFor(() => expect(calls).toContain("hotkey:CommandOrControl+Alt+j"));
    // The card's hint line re-renders with the new combo.
    await waitFor(() => expect(document.body.textContent).toContain("Press Ctrl+Alt+J in game"));
    settings.overlayHotkey = "CommandOrControl+Alt+Space";
  });

  it("the background toggle flips backgroundOverlay (default off)", async () => {
    render(<SettingsView />);
    openTab("overlay");
    const toggle = await screen.findByTestId("overlay-background-toggle");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(toggle.textContent).toContain("Off");
    fireEvent.click(toggle);
    await waitFor(() => expect(calls).toContain('set:{"backgroundOverlay":true}'));
    expect(screen.getByTestId("overlay-background-toggle").getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  it("status rings toggle flips the setting", async () => {
    render(<SettingsView />);
    openTab("items");
    const toggle = await screen.findByTestId("rings-toggle");
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    await waitFor(() => expect(calls).toContain('set:{"gridRings":false}'));
    expect(screen.getByTestId("rings-toggle").textContent).toBe("Off");
  });

  it("color-blind palette toggle flips the setting", async () => {
    render(<SettingsView />);
    openTab("items");
    const toggle = await screen.findByTestId("colorblind-toggle");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(toggle.hasAttribute("disabled")).toBe(false); // rings on by default
    fireEvent.click(toggle);
    await waitFor(() => expect(calls).toContain('set:{"colorBlindRings":true}'));
    expect(screen.getByTestId("colorblind-toggle").textContent).toBe("On");
  });

  it("color-blind toggle is disabled while rings are off", async () => {
    settings = { ...settings, gridRings: false };
    render(<SettingsView />);
    openTab("items");
    const rings = await screen.findByTestId("rings-toggle");
    expect(screen.getByTestId("colorblind-toggle").hasAttribute("disabled")).toBe(true);
    fireEvent.click(rings);
    await waitFor(() =>
      expect(screen.getByTestId("colorblind-toggle").hasAttribute("disabled")).toBe(false),
    );
  });

  it("the rings card explains both palettes with swatch legends", async () => {
    render(<SettingsView />);
    openTab("items");
    const normal = await screen.findByTestId("ring-legend-normal");
    expect(normal.innerHTML).toContain("ring-success");
    expect(normal.innerHTML).toContain("ring-danger");
    const colorBlind = screen.getByTestId("ring-legend-colorblind");
    expect(colorBlind.innerHTML).toContain("ring-info");
    expect(colorBlind.innerHTML).toContain("ring-orange");
  });
});

describe("SettingsView auto-refresh consent flow (2026-12-05 bug)", () => {
  it("picking an interval without consent opens the gate right there", async () => {
    render(<SettingsView />);
    openTab("inventory");
    await screen.findByTestId("consent-state"); // settings resolved before we click
    fireEvent.click(screen.getByTestId("refresh-5"));
    await waitFor(() => expect(calls).toContain('set:{"refreshMinutes":5}'));
    expect(await screen.findByTestId("consent-gate")).toBeTruthy();
  });

  it("paused schedule shows a warning + grant button; granting syncs immediately", async () => {
    render(<SettingsView />);
    openTab("inventory");
    expect(await screen.findByTestId("auto-refresh-paused")).toBeTruthy();
    refreshQueue.push({
      kind: "imported",
      items: 7,
      path: "memory-scan",
      at: "2026-12-05T00:00:00Z",
    });
    fireEvent.click(screen.getByTestId("grant-consent"));
    fireEvent.click(await screen.findByTestId("consent-accept"));
    await waitFor(() => expect(calls).toContain('set:{"scanConsent":true}'));
    expect((await screen.findByTestId("inventory-status")).textContent).toContain("7 items");
    await waitFor(() => expect(screen.queryByTestId("auto-refresh-paused")).toBeNull());
    expect(screen.getByTestId("sync-now")).toBeTruthy();
  });

  it("sync now runs a manual refresh while the schedule is active", async () => {
    settings = { ...settings, scanConsent: true };
    render(<SettingsView />);
    openTab("inventory");
    refreshQueue.push({
      kind: "imported",
      items: 3,
      path: "memory-scan",
      at: "2026-12-05T00:00:00Z",
    });
    fireEvent.click(await screen.findByTestId("sync-now"));
    await waitFor(() =>
      expect(screen.getByTestId("inventory-status").textContent).toContain("3 items"),
    );
  });

  it("no schedule affordances while the interval is off", async () => {
    settings = { ...settings, scanConsent: true, refreshMinutes: "off" };
    render(<SettingsView />);
    openTab("inventory");
    await screen.findByTestId("consent-state");
    expect(screen.queryByTestId("sync-now")).toBeNull();
    expect(screen.queryByTestId("grant-consent")).toBeNull();
    expect(screen.queryByTestId("auto-refresh-paused")).toBeNull();
  });
});

describe("SettingsView export + data (M5.1)", () => {
  it("export button shows the result line", async () => {
    exportQueue.push({ kind: "exported", path: "C:/out/snap.json", items: 8 });
    render(<SettingsView />);
    openTab("inventory");
    fireEvent.click(await screen.findByTestId("inventory-export"));
    expect((await screen.findByTestId("export-result")).textContent).toContain(
      "Exported 8 items to C:/out/snap.json",
    );
  });

  it("export canceled and error results are surfaced", async () => {
    exportQueue.push({ kind: "canceled" }, { kind: "error", message: "disk full" });
    render(<SettingsView />);
    openTab("inventory");
    fireEvent.click(await screen.findByTestId("inventory-export"));
    expect((await screen.findByTestId("export-result")).textContent).toContain("Export canceled.");
    fireEvent.click(screen.getByTestId("inventory-export"));
    await waitFor(() =>
      expect(screen.getByTestId("export-result").textContent).toContain("Export failed: disk full"),
    );
  });

  it("bundled data stamp is visible", async () => {
    render(<SettingsView />);
    const box = await screen.findByTestId("data-status");
    expect(box.textContent).toContain("App v0.1.0");
    expect(box.textContent).toContain("704 items");
    expect(box.textContent).toContain("33853");
    expect(box.textContent).toContain("Relic tables: 800");
    // featuresToAdd.md #4: one line per source; #7: each line that has a
    // recorded build stamp names it (drop rows carry no stamp).
    const lines = Array.from(box.querySelectorAll("p")).map((p) => p.textContent);
    expect(lines).toContainEqual(
      `Item database: 704 items — built ${new Date("2026-12-01T00:00:00Z").toLocaleDateString()}.`,
    );
    expect(lines).toContainEqual("Drop rows: 33853.");
    expect(lines).toContainEqual(
      `Relic tables: 800 — built ${new Date("2026-12-02T00:00:00Z").toLocaleDateString()}.`,
    );
  });

  it("data load failure and not-ready states are shown", async () => {
    dbStatus = {
      itemDb: { ready: false, builtAt: null, entries: 0 },
      drops: { ready: false, rows: 0 },
      relics: { ready: false, builtAt: null, tables: 0 },
      error: "ENOENT item-db.json",
    };
    render(<SettingsView />);
    expect((await screen.findByTestId("data-status")).textContent).toContain("ENOENT item-db.json");
  });

  it("missing item db -> drop lookups disabled note", async () => {
    dbStatus = {
      itemDb: { ready: false, builtAt: null, entries: 0 },
      drops: { ready: false, rows: 0 },
      relics: { ready: false, builtAt: null, tables: 0 },
      error: null,
    };
    render(<SettingsView />);
    expect((await screen.findByTestId("data-status")).textContent).toContain(
      "Item database missing",
    );
  });

  it("download icons button calls the prefetch API", async () => {
    render(<SettingsView />);
    openTab("items");
    fireEvent.click(screen.getByTestId("icons-download"));
    await waitFor(() => expect(calls).toContain("icons-prefetch"));
  });

  it("clear cache button wipes the icon cache", async () => {
    render(<SettingsView />);
    openTab("items");
    fireEvent.click(screen.getByTestId("icons-clear"));
    await waitFor(() => expect(calls).toContain("icons-clear"));
  });

  it("prefetch progress events render in the icon status line", async () => {
    let push: ((p: unknown) => void) | null = null;
    (window.api as unknown as Record<string, unknown>).onIconPrefetchProgress = (
      cb: (p: unknown) => void,
    ) => {
      push = cb;
      return () => {};
    };
    render(<SettingsView />);
    openTab("items");
    await act(async () => {
      push!({ done: false, processed: 12, total: 704, failed: 0 });
    });
    expect((await screen.findByTestId("icon-progress")).textContent).toContain("12/704");
    await act(async () => {
      push!({ done: true, processed: 704, total: 704, failed: 3 });
    });
    const line = (await screen.findByTestId("icon-progress")).textContent ?? "";
    expect(line).toContain("finished");
    expect(line).toContain("3 failed");
  });

  function pushUpdate(s: UpdateStatus): void {
    updateStatus = s;
    act(() => {
      for (const l of updateListeners) l(s);
    });
  }

  it("updates section starts idle with a manual check button", async () => {
    render(<SettingsView />);
    expect((await screen.findByTestId("update-status")).textContent).toContain("automatically");
    fireEvent.click(screen.getByTestId("update-check"));
    await waitFor(() => expect(calls).toContain("update-check"));
    expect(screen.queryByTestId("update-download")).toBeNull();
  });

  it("available update -> notes line + download button wired", async () => {
    render(<SettingsView />);
    await screen.findByTestId("update-check");
    pushUpdate({ kind: "available", version: "0.2.0", releaseNotes: "grid UI" });
    expect((await screen.findByTestId("update-status")).textContent).toContain(
      "Update available: 0.2.0 — grid UI",
    );
    fireEvent.click(screen.getByTestId("update-download"));
    await waitFor(() => expect(calls).toContain("update-download"));
  });

  it("downloading percent + downloaded install button wired", async () => {
    render(<SettingsView />);
    await screen.findByTestId("update-check");
    pushUpdate({ kind: "downloading", version: "0.2.0", percent: 42 });
    expect((await screen.findByTestId("update-status")).textContent).toContain("42%");
    pushUpdate({ kind: "downloaded", version: "0.2.0" });
    fireEvent.click(await screen.findByTestId("update-install"));
    await waitFor(() => expect(calls).toContain("update-install"));
    expect((await screen.findByTestId("update-status")).textContent).toContain("restart to apply");
  });

  it("not-available and error render their lines", async () => {
    render(<SettingsView />);
    await screen.findByTestId("update-check");
    pushUpdate({ kind: "not-available", current: "0.1.0" });
    expect((await screen.findByTestId("update-status")).textContent).toContain("latest version");
    pushUpdate({ kind: "error", message: "no latest.yml" });
    expect((await screen.findByTestId("update-status")).textContent).toContain("no latest.yml");
  });
});

describe("SettingsView tabs (2026-12-26 redesign)", () => {
  it("opens on General; each tab reveals only its own cards", async () => {
    render(<SettingsView />);
    // General is the default: theme, updates and bundled data render with
    // no click (the packaged e2e relies on exactly this).
    await screen.findByTestId("update-status");
    expect(screen.getByTestId("data-status")).toBeTruthy();
    expect(screen.getByTestId("theme-orokin-gold")).toBeTruthy();
    expect(screen.queryByTestId("inventory-refresh")).toBeNull();
    expect(screen.queryByTestId("overlay-toggle")).toBeNull();
    expect(screen.queryByTestId("rings-toggle")).toBeNull();
    expect(screen.queryByTestId("inventory-show-log")).toBeNull();

    openTab("inventory");
    expect(await screen.findByTestId("inventory-refresh")).toBeTruthy();
    expect(screen.queryByTestId("update-status")).toBeNull();

    openTab("overlay");
    expect(await screen.findByTestId("overlay-toggle")).toBeTruthy();
    // The relic-helper card is two groupings: behavior + contents.
    expect(screen.getByText("Overlay behavior")).toBeTruthy();
    expect(screen.getByText("Overlay contents")).toBeTruthy();
    expect(screen.getByTestId("overlay-filter")).toBeTruthy();
    expect(screen.queryByTestId("inventory-refresh")).toBeNull();

    openTab("items");
    expect(await screen.findByTestId("rings-toggle")).toBeTruthy();
    expect(screen.queryByTestId("overlay-toggle")).toBeNull();

    openTab("support");
    expect(await screen.findByTestId("inventory-show-log")).toBeTruthy();
    expect(screen.queryByTestId("rings-toggle")).toBeNull();
  });

  it("tablist exposes the selected tab and panel wiring", () => {
    render(<SettingsView />);
    expect(screen.getByTestId("settings-tabs").getAttribute("role")).toBe("tablist");
    const general = screen.getByTestId("settings-tab-general");
    expect(general.getAttribute("aria-selected")).toBe("true");
    expect(general.getAttribute("aria-controls")).toBe("settings-panel-general");
    expect(document.getElementById("settings-panel-general")).toBeTruthy();
    expect(screen.getByTestId("settings-tab-inventory").getAttribute("aria-selected")).toBe("false");
    openTab("items");
    expect(screen.getByTestId("settings-tab-items").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("settings-tab-general").getAttribute("aria-selected")).toBe("false");
    expect(document.getElementById("settings-panel-items")).toBeTruthy();
    expect(document.getElementById("settings-panel-general")).toBeNull();
  });

  it("arrow keys move the selection with focus, and wrap around", () => {
    render(<SettingsView />);
    const general = screen.getByTestId("settings-tab-general");
    fireEvent.keyDown(general, { key: "ArrowRight" });
    expect(screen.getByTestId("settings-tab-inventory").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(screen.getByTestId("settings-tab-inventory"));
    fireEvent.keyDown(screen.getByTestId("settings-tab-inventory"), { key: "ArrowRight" });
    expect(screen.getByTestId("settings-tab-overlay").getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByTestId("settings-tab-overlay"), { key: "ArrowLeft" });
    expect(screen.getByTestId("settings-tab-inventory").getAttribute("aria-selected")).toBe("true");
    // Wrapping left past General lands on Support; Home/End jump to the ends.
    fireEvent.keyDown(screen.getByTestId("settings-tab-general"), { key: "ArrowLeft" });
    expect(screen.getByTestId("settings-tab-support").getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByTestId("settings-tab-support"), { key: "Home" });
    expect(screen.getByTestId("settings-tab-general").getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByTestId("settings-tab-general"), { key: "End" });
    expect(screen.getByTestId("settings-tab-support").getAttribute("aria-selected")).toBe("true");
  });

  it("clicking a tab keeps the settings state (switch flips still work)", async () => {
    render(<SettingsView />);
    openTab("items");
    const toggle = await screen.findByTestId("rings-toggle");
    fireEvent.click(toggle);
    await waitFor(() => expect(calls).toContain('set:{"gridRings":false}'));
    // Back on General the app-level cards are untouched by the tab hopping.
    openTab("general");
    expect(screen.getByTestId("update-status")).toBeTruthy();
  });

  it("overlay hints hide the long copy behind info icons", async () => {
    render(<SettingsView />);
    openTab("overlay");
    await screen.findByTestId("overlay-toggle");
    // 2026-12-26 copy cleanup: none of the moved detail renders until hover.
    expect(document.body.textContent).not.toContain("Drag the panel");
    expect(document.body.textContent).not.toContain("task manager");
    expect(document.body.textContent).not.toContain("pinned as working-on");
    // The behavior blurb itself stays: two sentences, hotkey inline.
    expect(document.body.textContent).toContain("always-on-top list");

    fireEvent.mouseEnter(screen.getByTestId("overlay-behavior-info"));
    expect(screen.getByTestId("overlay-behavior-info-tooltip").textContent).toContain("EE.log");

    fireEvent.mouseEnter(screen.getByTestId("overlay-background-info"));
    expect(screen.getByTestId("overlay-background-info-tooltip").textContent).toContain(
      "task manager",
    );

    fireEvent.mouseEnter(screen.getByTestId("overlay-contents-info"));
    expect(screen.getByTestId("overlay-contents-info-tooltip").textContent).toContain(
      "pinned as working-on",
    );
  });
});
