// Main-process inventory state + IPC wiring (SPEC M3). Import paths run
// through the tested service; scan refresh is dependency-injected so the
// whole flow is unit-testable without a game process (the FFI layer itself
// lives in main/scan/platform/** and is excluded from coverage).

import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { readFile as fsRead, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AppSettings, InventoryStatus } from "../../shared/api";
import { DEFAULT_SETTINGS, type ExportResult } from "../../shared/api";
import { IPC } from "../../shared/ipcChannels";
import { importInventoryFile } from "./importService";
import { normalizeInventory, parseInventoryJson } from "./normalize";
import { AuthzCache, describeAuthz, fetchInventoryJson, type FetchLike } from "./fetchService";
import {
  BUILTIN_PROFILE,
  parseScanProfile,
  processNamesFor,
  type ScanProfile,
} from "../scan/profile";
import { createAuthzCollector } from "../scan/loginAuthz";
import type { ScanBackend } from "../scan/platform/types";
import { loadJson, saveJsonAtomic, type PersistenceFs } from "../persistence";
import { logError, logInfo } from "../log";
import { refreshIntervalMs, sanitizeRefreshMinutes } from "../util/refreshPolicy";
import {
  sanitizeOverlayEra,
  sanitizeOverlayFilter,
  sanitizeOverlayHotkey,
} from "../util/overlayPolicy";
import { startEeLogWatcher, type EeFs } from "./eeLog";
import { resolveEeLogPath } from "./eeLogPath";
import {
  deserializeInventory,
  serializeInventory,
  type NormalizedInventory,
  type SerializedInventory,
} from "./types";

const IMPORT_FILTERS = [{ name: "Inventory", extensions: ["json", "dat"] }];

export interface ScanDeps {
  /** Lazily resolved so tests never touch koffi. */
  loadBackend: () => ScanBackend | null;
  fetchImpl: FetchLike;
  /** resources/scan-profiles.json text, or null to use the builtin. */
  readProfile: () => Promise<string | null>;
  /** M6.2 login watcher: EE.log discovery (null = no watcher), tail reader, poll. */
  eePath: () => string | null;
  eeFs?: EeFs;
  eeIntervalMs?: number;
  /** M6.3 relic picker events observed on the same EE.log tail (overlay hook). */
  onPickerOpen?: (tier: string | null) => void;
  onPickerClose?: () => void;
  /** 2026-12-21: game-window focus flips (WM_ACTIVATEAPP) — overlay hide/re-show. */
  onGameFocus?: (focused: boolean) => void;
  /** M6.3: fired after startup load and after every SETTINGS_SET (overlay toggle). */
  onSettings?: (settings: AppSettings) => void;
}

/* v8 ignore start */ // production wiring to the FFI/fetch layer (excluded dirs);
// every consumer is tested against injected fakes — see inventoryService.test.ts
const defaultScanDeps = (): ScanDeps => ({
  // Lazy: platform FFI module must not load outside its OS.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  loadBackend: () => require("../scan").loadBackend(),
  fetchImpl: (url) =>
    fetch(url).then((r) => ({ ok: r.ok, status: r.status, text: () => r.text() })),
  readProfile: async () => {
    try {
      return await fsRead(path.join(process.resourcesPath ?? ".", "scan-profiles.json"), "utf8");
    } catch {
      return null;
    }
  },
  eePath: () => resolveEeLogPath(),
});
/* v8 ignore stop */

export interface InventoryAccess {
  /** Latest loaded snapshot (null until an import/refresh succeeds). */
  getInventory: () => NormalizedInventory | null;
  /** Eagerly restore the stored snapshot at startup (idempotent). */
  restore: () => Promise<void>;
  /**
   * 2026-12-25: apply a settings patch (sanitize + persist + broadcast),
   * the same path as the SETTINGS_SET IPC. Exposed so main.ts can persist
   * the overlay hotkey only after its registration succeeded.
   */
  setSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  /** Stop the auto-refresh timer and EE.log watcher (shutdown/tests). */
  stop: () => void;
}

export function registerInventoryIpc(scan: Partial<ScanDeps> = {}): InventoryAccess {
  const deps: ScanDeps = { ...defaultScanDeps(), ...scan };
  let status: InventoryStatus = { kind: "none" };
  let loaded = false;
  let current: NormalizedInventory | null = null;
  let settings: AppSettings = DEFAULT_SETTINGS;
  const authzCache = new AuthzCache();

  const fs: PersistenceFs = {
    write: async (p, data) => {
      await writeFile(p, data);
    },
    rename: (from, to) => rename(from, to),
    read: (p) => fsRead(p, "utf8"),
  };
  const pdeps = { fs, now: () => new Date() };
  const dataPath = () => path.join(app.getPath("userData"), "inventory.json");
  const settingsPath = () => path.join(app.getPath("userData"), "settings.json");

  const setStatus = (next: InventoryStatus): void => {
    status = next;
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send(IPC.INVENTORY_STATUS_UPDATED, next);
    }
  };

  let settingsPromise: Promise<void> | null = null;
  const loadSettings = (): Promise<void> => {
    // memoized promise (not a boolean flag): concurrent callers must wait for
    // the actual load, never see half-initialized settings.
    if (settingsPromise === null) {
      settingsPromise = (async () => {
        const { data } = await loadJson<Partial<AppSettings>>(pdeps, settingsPath());
        const merged =
          typeof data === "object" && data !== null
            ? { ...DEFAULT_SETTINGS, ...data }
            : DEFAULT_SETTINGS;
        settings = {
          scanConsent:
            typeof merged.scanConsent === "boolean"
              ? merged.scanConsent
              : DEFAULT_SETTINGS.scanConsent,
          refreshMinutes: sanitizeRefreshMinutes(merged.refreshMinutes),
          relicOverlay:
            typeof merged.relicOverlay === "boolean"
              ? merged.relicOverlay
              : DEFAULT_SETTINGS.relicOverlay,
          relicOverlayFilter: sanitizeOverlayFilter(merged.relicOverlayFilter),
          relicOverlayEra: sanitizeOverlayEra(merged.relicOverlayEra),
          overlayHotkey: sanitizeOverlayHotkey(merged.overlayHotkey),
          backgroundOverlay:
            typeof merged.backgroundOverlay === "boolean"
              ? merged.backgroundOverlay
              : DEFAULT_SETTINGS.backgroundOverlay,
          iconPrefetchAsked:
            typeof merged.iconPrefetchAsked === "boolean"
              ? merged.iconPrefetchAsked
              : DEFAULT_SETTINGS.iconPrefetchAsked,
          welcomeAsked:
            typeof merged.welcomeAsked === "boolean"
              ? merged.welcomeAsked
              : DEFAULT_SETTINGS.welcomeAsked,
          gridRings:
            typeof merged.gridRings === "boolean" ? merged.gridRings : DEFAULT_SETTINGS.gridRings,
          colorBlindRings:
            typeof merged.colorBlindRings === "boolean"
              ? merged.colorBlindRings
              : DEFAULT_SETTINGS.colorBlindRings,
        };
      })();
    }
    return settingsPromise;
  };

  const ensureLoaded = async (): Promise<void> => {
    if (loaded) return;
    loaded = true;
    const { data } = await loadJson<SerializedInventory>(pdeps, dataPath());
    if (data && Array.isArray(data.entries)) {
      current = deserializeInventory(data);
      status = {
        kind: "imported",
        items: data.entries.length,
        path: data.rawPath,
        at: data.fetchedAt,
      };
    }
  };

  const profileFor = async (): Promise<ScanProfile> => {
    const text = await deps.readProfile();
    if (text === null) return BUILTIN_PROFILE;
    try {
      logInfo("inventory", "scan profile: hot-fix file (resources/scan-profiles.json)");
      return parseScanProfile(text);
    } catch (err) {
      // Broken hot-fix file: never brick the scan, but leave a trace — a
      // game update changing the auth layout is exactly when this matters.
      logError("inventory", "scan-profiles.json invalid — using the builtin profile", err);
      return BUILTIN_PROFILE;
    }
  };

  ipcMain.handle(IPC.INVENTORY_GET_STATUS, async () => {
    await ensureLoaded();
    return status;
  });

  ipcMain.handle(IPC.INVENTORY_IMPORT_FILE, async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: "Import inventory",
      filters: IMPORT_FILTERS,
      properties: ["openFile"],
    });
    if (canceled || filePaths.length === 0) return { kind: "canceled" } satisfies InventoryStatus;

    logInfo("inventory", `import requested: ${filePaths[0]}`);
    try {
      const inv: NormalizedInventory = await importInventoryFile(filePaths[0], {
        fetchedAt: new Date().toISOString(),
        readFile: async (p) => new Uint8Array(await fsRead(p)),
      });
      await saveJsonAtomic(pdeps, dataPath(), serializeInventory(inv));
      loaded = true;
      current = inv;
      const next: InventoryStatus = {
        kind: "imported",
        items: inv.entries.size,
        path: inv.rawPath,
        at: inv.fetchedAt,
      };
      setStatus(next);
      logInfo("inventory", `imported ${inv.entries.size} entries from ${filePaths[0]}`);
      return next;
    } catch (err) {
      logError("inventory", `import failed (${filePaths[0]})`, err);
      const failed: InventoryStatus = {
        kind: "error",
        message: err instanceof Error ? err.message : String(err),
      };
      setStatus(failed);
      return failed;
    }
  });

  ipcMain.handle(IPC.INVENTORY_EXPORT, async () => {
    await ensureLoaded();
    if (current === null)
      return { kind: "error", message: "no inventory loaded to export" } satisfies ExportResult;
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: "Export inventory snapshot",
      defaultPath: "cephalon-menrva-inventory.json",
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (canceled || filePath === undefined || filePath === "")
      return { kind: "canceled" } satisfies ExportResult;
    try {
      // Snapshot format: importInventoryFile recognizes it and round-trips.
      await writeFile(filePath, JSON.stringify(serializeInventory(current), null, 2), "utf8");
      return {
        kind: "exported",
        path: filePath,
        items: current.entries.size,
      } satisfies ExportResult;
    } catch (err) {
      return {
        kind: "error",
        message: err instanceof Error ? err.message : String(err),
      } satisfies ExportResult;
    }
  });

  // Settings "Clear cache" (manual-testing aid): wipe the stored snapshot —
  // disk + the in-memory copy the engines read — and broadcast the cleared
  // state. The checklist/relic views refetch on the status push, so the whole
  // UI falls back to "no inventory" without a restart. Settings, consent and
  // pins are deliberately kept: this resets data, not preferences.
  ipcMain.handle(IPC.INVENTORY_CLEAR, async () => {
    await rm(dataPath(), { force: true }); // a missing snapshot is not an error
    loaded = true; // ensureLoaded must never resurrect the wiped file
    current = null;
    const next: InventoryStatus = { kind: "none" };
    setStatus(next);
    return next;
  });

  const runRefresh = async (trigger: string): Promise<InventoryStatus> => {
    logInfo("inventory", `refresh started (trigger: ${trigger})`);
    if (!settings.scanConsent) {
      logInfo("inventory", "refresh refused: memory-scan consent not granted");
      return { kind: "needs-consent" } satisfies InventoryStatus;
    }

    try {
      const backend = deps.loadBackend();
      if (!backend) throw new Error("memory scan is not supported on this platform");
      const profile = await profileFor();
      const names = processNamesFor(process.platform, profile);
      const proc = backend.findProcess(names);
      if (!proc) {
        // Benign, not an error: the game simply is not running (auto-refresh
        // ticks land here constantly on machines that game separately). The
        // status bar says "Warframe not running"; a stored snapshot stays
        // valid and the dashboard keeps working.
        logInfo("inventory", `game process not found (looked for: ${names.join(", ")})`);
        const closed: InventoryStatus = { kind: "game-closed" };
        setStatus(closed);
        return closed;
      }
      logInfo("inventory", `game process found: ${proc.name} (pid ${proc.pid})`);

      let authz = authzCache.get(proc.pid);
      if (authz === null) {
        logInfo("inventory", "scanning game memory for the auth string");
        // Broadcast the transient state before the walk: the scan is async
        // now (event loop keeps turning), but it still takes seconds on a
        // loaded game and the bar should say so (2026-12-10 freeze report).
        setStatus({ kind: "scanning" });
        // One walk feeds both signals: the query string (pickAuthz semantics,
        // which may end the walk early) and login.php's response — the fallback
        // for 2026.12.08+ builds where the query string is already gone.
        const collector = createAuthzCollector(profile);
        for await (const chunk of backend.regions(proc.pid)) {
          collector.feed(chunk);
          if (collector.primaryDone) break; // acceptCount winner: pickAuthz stops here too
        }
        const found = collector.resolve();
        authz = found.authz;
        if (authz === null) {
          throw new Error("no auth string found in game memory");
        }
        authzCache.set(proc.pid, authz); // valid for this game process (senpai README)
        if (found.source === "login") {
          // account id only — describeAuthz masks the nonce (session-auth material)
          logInfo(
            "inventory",
            `auth string rebuilt from login response (account ${describeAuthz(authz)})`,
          );
        } else {
          logInfo("inventory", `auth string found (account ${describeAuthz(authz)})`);
        }
      } else {
        logInfo("inventory", `auth string cache hit (pid ${proc.pid})`);
      }

      logInfo("inventory", "fetching inventory.php");
      const text = await fetchInventoryJson(authz, deps.fetchImpl);
      logInfo("inventory", `inventory.php responded (${text.length} chars)`);
      const raw = parseInventoryJson(text);
      // safe: authz was validated to start with "?accountId="
      const accountId = new URLSearchParams(authz.slice(1)).get("accountId")!;
      const inv = normalizeInventory(raw, {
        fetchedAt: new Date().toISOString(),
        accountId,
        rawPath: "memory-scan",
      });
      logInfo("inventory", `normalized ${inv.entries.size} entries (account ${accountId})`);
      await saveJsonAtomic(pdeps, dataPath(), serializeInventory(inv));
      logInfo("inventory", `snapshot saved (${dataPath()})`);
      loaded = true;
      current = inv;
      const next: InventoryStatus = {
        kind: "imported",
        items: inv.entries.size,
        path: "memory-scan",
        at: inv.fetchedAt,
      };
      setStatus(next);
      return next;
    } catch (err) {
      authzCache.clear(); // a stale/revoked authz should never be retried blindly
      logError("inventory", `refresh failed (trigger: ${trigger})`, err);
      const failed: InventoryStatus = {
        kind: "error",
        message: err instanceof Error ? err.message : String(err),
      };
      setStatus(failed);
      return failed;
    }
  };

  ipcMain.handle(IPC.INVENTORY_REFRESH, async () => {
    await loadSettings();
    return startRefresh("manual");
  });

  // One refresh at a time: button, timer and the EE.log login trigger may
  // overlap; concurrent callers share the in-flight run instead of racing
  // two memory scans for one game process.
  let inflight: Promise<InventoryStatus> | null = null;
  const startRefresh = (trigger: string): Promise<InventoryStatus> => {
    if (inflight === null) {
      inflight = runRefresh(trigger).finally(() => {
        inflight = null;
      });
    }
    return inflight;
  };

  // Auto-refresh timer (SPEC §4): picker value + hard 5-min floor via
  // refreshPolicy. Re-armed after every tick regardless of outcome so a
  // closed game or failed fetch never kills the schedule.
  let timer: ReturnType<typeof setTimeout> | null = null;
  const armAutoRefresh = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const ms = refreshIntervalMs(settings.refreshMinutes);
    if (ms === null || !settings.scanConsent) return;
    timer = setTimeout(() => {
      timer = null;
      void startRefresh("timer").finally(armAutoRefresh);
    }, ms);
    timer.unref(); // never hold the event loop open (tests, quit flow)
  };

  // Login watcher (SPEC M6.2): EE.log tail -> refresh on game login. Same
  // consent gate as every other memory-scan path; re-armed with settings.
  let stopWatcher: (() => void) | null = null;
  /**
   * Consent the running watcher was armed with. Unrelated settings writes
   * (era chips, filters, toggles) must NOT restart it: every restart re-seeds
   * the tail at EOF and silently skips lines written in the gap (2026-12-21
   * race, flagged during overlay-focus forensics). A real consent change
   * still re-arms — a fresh tail is the correct semantics there.
   */
  let watcherConsent: boolean | null = null;
  const armLoginWatcher = (): void => {
    if (watcherConsent === settings.scanConsent) return;
    watcherConsent = settings.scanConsent;
    if (stopWatcher !== null) {
      stopWatcher();
      stopWatcher = null;
    }
    if (!settings.scanConsent) return;
    stopWatcher = startEeLogWatcher({
      eeLogPath: deps.eePath(),
      fs: deps.eeFs,
      intervalMs: deps.eeIntervalMs,
      onLogin: () => void startRefresh("login"),
      onPickerOpen: deps.onPickerOpen,
      onPickerClose: deps.onPickerClose,
      onGameFocus: deps.onGameFocus,
    });
  };

  ipcMain.handle(IPC.SETTINGS_GET, async () => {
    await loadSettings();
    return settings;
  });

  // Shared by the SETTINGS_SET IPC and the exposed setSettings (main.ts
  // persists the overlay hotkey through it once registration succeeded).
  const applySettingsPatch = async (next: Partial<AppSettings>): Promise<AppSettings> => {
    await loadSettings();
    const patch = typeof next === "object" && next !== null ? next : {};
    settings = {
      scanConsent:
        typeof patch.scanConsent === "boolean" ? patch.scanConsent : settings.scanConsent,
      refreshMinutes: sanitizeRefreshMinutes(patch.refreshMinutes ?? settings.refreshMinutes),
      relicOverlay:
        typeof patch.relicOverlay === "boolean" ? patch.relicOverlay : settings.relicOverlay,
      relicOverlayFilter: sanitizeOverlayFilter(
        patch.relicOverlayFilter ?? settings.relicOverlayFilter,
      ),
      relicOverlayEra: sanitizeOverlayEra(patch.relicOverlayEra ?? settings.relicOverlayEra),
      overlayHotkey: sanitizeOverlayHotkey(patch.overlayHotkey ?? settings.overlayHotkey),
      backgroundOverlay:
        typeof patch.backgroundOverlay === "boolean"
          ? patch.backgroundOverlay
          : settings.backgroundOverlay,
      iconPrefetchAsked:
        typeof patch.iconPrefetchAsked === "boolean"
          ? patch.iconPrefetchAsked
          : settings.iconPrefetchAsked,
      welcomeAsked:
        typeof patch.welcomeAsked === "boolean" ? patch.welcomeAsked : settings.welcomeAsked,
      gridRings: typeof patch.gridRings === "boolean" ? patch.gridRings : settings.gridRings,
      colorBlindRings:
        typeof patch.colorBlindRings === "boolean"
          ? patch.colorBlindRings
          : settings.colorBlindRings,
    };
    await saveJsonAtomic(pdeps, settingsPath(), settings);
    armAutoRefresh();
    armLoginWatcher();
    deps.onSettings?.(settings);
    return settings;
  };

  ipcMain.handle(IPC.SETTINGS_SET, (_e, next: Partial<AppSettings>) => applySettingsPatch(next));

  // Bug report 2026-12-05 ("restarting the app while Warframe was open did
  // not load inventory on open"): the login watcher only reacts to NEW login
  // lines (it tails from EOF) and the timer waits a full interval, so a
  // restart fetched nothing until the first tick landed. When consent is
  // already granted and a game process is detectable, fetch once at startup.
  // Silent otherwise — a cold start without the game must never paint an
  // error status over a good snapshot.
  const startupFetch = async (): Promise<void> => {
    if (!settings.scanConsent || settings.refreshMinutes === "off") return;
    try {
      const backend = deps.loadBackend();
      if (!backend) return;
      const profile = await profileFor();
      if (!backend.findProcess(processNamesFor(process.platform, profile))) return;
    } catch {
      return; // FFI unavailable on this platform: nothing to check, nothing to do
    }
    void startRefresh("startup");
  };

  // Start the schedule + login watcher as soon as settings are known (startup).
  void loadSettings().then(() => {
    armAutoRefresh();
    armLoginWatcher();
    deps.onSettings?.(settings);
    void startupFetch();
  });

  const stop = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (stopWatcher !== null) {
      stopWatcher();
      stopWatcher = null;
    }
  };

  return {
    getInventory: () => current,
    restore: ensureLoaded,
    stop,
    setSettings: applySettingsPatch,
  };
}
