import { app, BrowserWindow, dialog, globalShortcut, ipcMain, shell } from "electron";
import { copyFileSync, cpSync, existsSync, mkdirSync } from "node:fs";
import { readFile as fsRead, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { registerInventoryIpc } from "./inventory/service";
import { registerDataService } from "./data/service";
import { registerCompletionIpc } from "./completion/service";
import { registerCraftingUsageIpc } from "./crafting/service";
import { registerRelicIpc } from "./relics/service";
import { makeOverlayWindow, registerOverlay } from "./overlay/service";
import { createHotkeyManager } from "./overlay/hotkey";
import { startFocusPoller, type FocusPoller, type ForegroundProbe } from "./overlay/focusPoller";
import { BUILTIN_PROFILE } from "./scan/profile";
import { registerIconScheme, registerIconService } from "./icons/service";
import { registerUpdateIpc } from "./update/service";
import { copyLogTo, getLogPath, initMainLog, logError, logInfo } from "./log";
import type { LogExportResult } from "../shared/api";
import { IPC } from "../shared/ipcChannels";

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const SMOKE = process.env.WFC_SMOKE === "1";
// Resolves once the relic-resource smoke marker has been emitted (success or
// failure); assigned in whenReady and awaited before the smoke-mode exit so
// scripts/smoke-packaged.mjs never races the app quitting mid-load.
let relicSmoke: Promise<void> = Promise.resolve();

// One-time data migration for the WFCompletionist -> Cephalon Menrva rename:
// pre-rename builds stored saves under %APPDATA%\<package name> (Electron
// resolves app.name from the package.json `name` field when no top-level
// productName exists). Carry the JSON saves and the icon cache over so the
// first renamed launch never looks like data loss. Best effort: missing
// files are re-created by the app, and the legacy folder is left untouched.
function migrateLegacyUserData(): void {
  // Harnesses (e2e/smoke via CI) pass an explicit --user-data-dir and seed
  // their own data; never migrate into those.
  if (process.argv.some((a) => a.startsWith("--user-data-dir"))) return;
  const target = app.getPath("userData");
  if (existsSync(path.join(target, "settings.json"))) return; // new folder already live
  for (const legacyName of ["wfcompletionist", "WFCompletionist"]) {
    const legacy = path.join(app.getPath("appData"), legacyName);
    if (!existsSync(legacy)) continue;
    try {
      mkdirSync(target, { recursive: true });
      for (const file of ["inventory.json", "settings.json", "completion-overrides.json"]) {
        const from = path.join(legacy, file);
        const to = path.join(target, file);
        if (existsSync(from) && !existsSync(to)) copyFileSync(from, to);
      }
      const legacyIcons = path.join(legacy, "icon-cache");
      const targetIcons = path.join(target, "icon-cache");
      if (existsSync(legacyIcons) && !existsSync(targetIcons)) {
        cpSync(legacyIcons, targetIcons, { recursive: true });
      }
    } catch {
      // best effort only: a fresh start is acceptable
    }
    return; // first existing candidate wins (Windows folders are case-insensitive)
  }
}

// wfc-icon:// must be registered as a standard scheme before app ready.
registerIconScheme();
migrateLegacyUserData();

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    title: "Cephalon Menrva",
    // Custom titlebar in the renderer (SPEC §3).
    frame: false,
    titleBarStyle: "hidden",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once("ready-to-show", () => win.show());

  if (SMOKE) {
    win.webContents.on("did-finish-load", () => {
      // Assert the shell actually mounted, not just that the page loaded.
      void win.webContents
        .executeJavaScript(
          "!!window.api && " +
            "!!document.querySelector('[data-testid=\"titlebar\"]') && " +
            "!!document.querySelector('[data-testid=\"sidebar\"]') && " +
            "!!document.querySelector('[data-testid=\"statusbar\"]')",
        )
        .then((shellMounted: boolean) => {
          console.log(`[smoke] renderer loaded, shell mounted: ${shellMounted}`);
          if (!shellMounted) {
            app.exit(1);
            return;
          }
          // Let the relic-resource marker flush before quitting so the
          // packaged smoke's "relics loaded" check can't race the exit.
          void relicSmoke.then(() => setTimeout(() => app.quit(), 500));
        })
        .catch(() => app.exit(1));
    });
    win.webContents.on("did-fail-load", (_e, code, desc) => {
      console.error(`[smoke] load failed: ${code} ${desc}`);
      app.exit(1);
    });
  }

  if (DEV_SERVER_URL) {
    void win.loadURL(DEV_SERVER_URL);
  } else {
    void win.loadFile(path.join(__dirname, "../../renderer/index.html"));
  }
  return win;
}

/**
 * Windows-only OS foreground probe; every other platform gets a probe that
 * never answers (the EE.log WM_ACTIVATEAPP path is the signal there). The
 * real module calls koffi.load() at import time, so it is required lazily —
 * same convention as scan/index.ts.
 */
function loadForegroundProbe(): ForegroundProbe {
  if (process.platform !== "win32") return () => null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod: typeof import("./overlay/foregroundWin") = require("./overlay/foregroundWin");
  // The builtin process list: a hot-fix profile could rename the game, but
  // Warframe's exe name has never changed, and a miss just keeps the probe
  // quiet (the EE.log path still covers focus).
  return mod.createWindowsForegroundProbe(BUILTIN_PROFILE.processes.win, process.pid);
}

function registerIpcHandlers(): void {
  ipcMain.handle(IPC.APP_PING, () => ({
    name: app.getName(),
    version: app.getVersion(),
  }));
  ipcMain.on(IPC.WINDOW_MINIMIZE, (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
  ipcMain.on(IPC.WINDOW_MAXIMIZE, (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  ipcMain.on(IPC.WINDOW_CLOSE, (e) => BrowserWindow.fromWebContents(e.sender)?.close());

  ipcMain.handle(IPC.OPEN_EXTERNAL, (_e, url: string) => {
    if (/^https?:\/\//.test(url)) return shell.openExternal(url);
    return Promise.reject(new Error("only http(s) URLs may be opened"));
  });
  // Troubleshooting: reveal the log file so users can attach it to bug
  // reports without hunting through %APPDATA% (Settings -> Inventory card).
  ipcMain.handle(IPC.LOG_SHOW, async () => {
    const file = getLogPath();
    if (file === "") return; // logger never initialized: nothing to reveal
    await shell.showItemInFolder(file);
  });
  // ...and export a copy to a folder of the user's choice (e.g. straight to
  // the Desktop) — same purpose, no navigating required.
  ipcMain.handle(IPC.LOG_EXPORT, async (): Promise<LogExportResult> => {
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: "Export troubleshooting log",
      defaultPath: "cephalon-menrva-log.txt",
      filters: [{ name: "Text file", extensions: ["txt"] }],
    });
    if (canceled || filePath === undefined || filePath === "")
      return { kind: "canceled" } satisfies LogExportResult;
    try {
      await copyLogTo(filePath);
      return { kind: "exported", path: filePath } satisfies LogExportResult;
    } catch (err) {
      return {
        kind: "error",
        message: err instanceof Error ? err.message : String(err),
      } satisfies LogExportResult;
    }
  });
}

app.whenReady().then(async () => {
  // First thing after ready: the log file exists from boot on, so "show log"
  // always has something to reveal and startup itself is traceable.
  initMainLog(app.getPath("userData"));
  logInfo("app", `Cephalon Menrva v${app.getVersion()} started (${process.platform})`);
  registerIpcHandlers();
  const data = registerDataService();
  registerIconService(data); // protocol.handle + IPC (scheme registered above)
  registerUpdateIpc(); // auto-update (packaged builds only; SPEC M6.4)
  // 2026-12-21: OS foreground poll — EE.log's WM_ACTIVATEAPP lines flush
  // lazily (37 s of backlog observed in one live session), so focus is read
  // from the OS directly as well. Windows-only; elsewhere the probe has no
  // opinion and the poller stays inert (the log path keeps working).
  const foregroundProbe = loadForegroundProbe();
  const overlay = registerOverlay({
    createWindow: makeOverlayWindow,
    isGameFocusedNow: foregroundProbe,
  });
  let focusPoller: FocusPoller | null = null;
  // 2026-12-21: the overlay ✕ (and Esc/h in the panel) hides instantly —
  // EE.log carries no line for Esc from the relic screen back to the hub
  // (verified against a live log: a 13 s silent gap), so the close line
  // only arrives with the next UI. Logged so a manual hide is traceable.
  ipcMain.on(IPC.OVERLAY_HIDE, () => {
    logInfo("overlay", "manual hide requested (overlay ✕/Esc)");
    overlay.onClose("manual");
  });
  // 2026-12-25: the toggle hotkey is user-configurable (Settings -> Relic
  // helper overlay); the old fixed Ctrl+Shift+Space clashed with Warframe's
  // own keybinds, so the default is now Ctrl+Alt+Space. The manager keeps
  // exactly one combo registered, re-registers on every settings change,
  // and rejects a combo another app already owns (the previous one stays
  // live). Registration rides the settings stream: onSettings fires at
  // startup and after every patch, and hotkeys.set is a no-op when the
  // combo did not change.
  const hotkeys = createHotkeyManager({
    // electron's globalShortcut.unregister returns void; the driver
    // interface wants a boolean.
    shortcut: {
      register: (accel, handler) => globalShortcut.register(accel, handler),
      unregister: (accel) => {
        globalShortcut.unregister(accel);
        return true;
      },
    },
    onToggle: () => overlay.toggleManual(),
  });
  app.on("will-quit", () => globalShortcut.unregisterAll());
  // 2026-12-26: the hidden prewarmed overlay window used to keep the whole
  // process alive after the app window was closed — the EE.log watcher and
  // the global hotkey then ran "invisibly" (the overlay could still pop up
  // over the game while Cephalon Menrva appeared to be off). Closing the
  // app window now exits the app unless the user opted into
  // settings.backgroundOverlay; quitting explicitly (task manager / tray)
  // is the way to keep it running. Declared before registerInventoryIpc:
  // onSettings can fire as soon as the async settings load settles.
  let mainWindow: BrowserWindow | null = null;
  let backgroundOverlay = false; // default off; synced from onSettings below
  let overlayEnabled = true;
  const inventory = registerInventoryIpc({
    onPickerOpen: (tier) => overlay.onOpen(tier),
    onPickerClose: () => overlay.onClose(),
    // 2026-12-21: WM_ACTIVATEAPP — step aside when the game is unfocused so
    // the overlay never floats over the desktop; re-show on return if the
    // picker was still open (settle delay lets a late close line cancel it).
    onGameFocus: (focused) => overlay.onGameFocus(focused),
    // onSettings fires at startup and on every change: keep the toggle in
    // sync and prewarm the window (hidden) so the first picker open is instant.
    onSettings: (s) => {
      overlay.setEnabled(s.relicOverlay);
      hotkeys.set(s.overlayHotkey);
      // 2026-12-26: the main-window close handler reads these (off by
      // default: closing the app window exits the app, overlay included).
      backgroundOverlay = s.backgroundOverlay;
      overlayEnabled = s.relicOverlay;
      if (s.relicOverlay) {
        overlay.prewarm();
        // Idempotent while enabled: settings writes (era chips etc.) must not
        // restart the poll and lose the focus baseline.
        focusPoller ??= startFocusPoller({
          probe: foregroundProbe,
          onChange: (focused) => overlay.onGameFocus(focused),
        });
      } else {
        focusPoller?.stop();
        focusPoller = null;
      }
    },
  });
  // 2026-12-25: Settings -> overlay hotkey picker. Register first, persist
  // second: a combo another app owns (or an invalid one) is reported back
  // without touching the stored settings, so the UI can say why and the
  // previous hotkey stays live. Persist failures (disk) keep the hotkey
  // running for this session and only log.
  ipcMain.handle(IPC.OVERLAY_HOTKEY_SET, async (_e, combo: unknown) => {
    const result = hotkeys.set(typeof combo === "string" ? combo : "");
    if (result.ok) {
      try {
        await inventory.setSettings({ overlayHotkey: result.hotkey });
      } catch (err) {
        logError("overlay", "hotkey registered but could not be persisted", err);
      }
    }
    return result;
  });
  const completion = registerCompletionIpc({
    getItemDb: data.getItemDb,
    getInventory: inventory.getInventory,
    persistence: {
      fs: {
        write: async (p, d) => {
          await writeFile(p, d);
        },
        rename,
        read: (p) => fsRead(p, "utf8"),
      },
      now: () => new Date(),
    },
  });
  registerRelicIpc({
    getRelicTables: async () => (await data.getRelicDb()).tables,
    getInventory: inventory.getInventory,
    getChecklist: completion.getChecklist,
  });
  // Smoke marker (scripts/smoke-packaged.mjs): the relic tables are a
  // separate bundled resource, so a packaging slip must not go unnoticed.
  // Failures are swallowed — the smoke check fails on the missing marker and
  // the renderer shows its own error state.
  relicSmoke = data
    .getRelicDb()
    .then((db) => console.log(`[smoke] relics loaded: ${db.tables.length} tables`))
    .catch(() => undefined);
  // M6.8: crafting-ingredient usage — live wiki check on boot, bundled
  // fallback when offline (default deps handle fetch + resource lookup).
  registerCraftingUsageIpc({ getItemDb: data.getItemDb });
  // Restore the stored snapshot BEFORE the window exists, so the first
  // completion query on boot already sees the saved inventory.
  await inventory.restore();
  // 2026-12-26: closing the app window exits the app unless background mode
  // is on (see the declarations above registerInventoryIpc).
  const attachMainWindow = (win: BrowserWindow): void => {
    mainWindow = win;
    win.on("closed", () => {
      mainWindow = null;
      if (!backgroundOverlay) {
        // Take the overlay window down too, so window-all-closed fires and
        // the app really exits (instead of lingering as a hidden window).
        logInfo("app", "main window closed; stopping overlay (background mode off)");
        overlay.stop();
      }
    });
  };
  attachMainWindow(createWindow());

  app.on("activate", () => {
    // macOS: clicking the dock icon with no windows. Recreate the main
    // window (and the overlay it may have stopped) as needed.
    if (mainWindow === null || mainWindow.isDestroyed()) attachMainWindow(createWindow());
    if (overlayEnabled) overlay.prewarm();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
