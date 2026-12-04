import { app, BrowserWindow, ipcMain, shell } from "electron";
import { readFile as fsRead, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { registerInventoryIpc } from "./inventory/service";
import { registerDataService } from "./data/service";
import { registerCompletionIpc } from "./completion/service";
import { registerCraftingUsageIpc } from "./crafting/service";
import { registerRelicIpc } from "./relics/service";
import { makeOverlayWindow, registerOverlay } from "./overlay/service";
import { registerIconScheme, registerIconService } from "./icons/service";
import { registerUpdateIpc } from "./update/service";
import { IPC } from "../shared/ipcChannels";

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const SMOKE = process.env.WFC_SMOKE === "1";

// wfc-icon:// must be registered as a standard scheme before app ready.
registerIconScheme();

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    title: "WFCompletionist",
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
          setTimeout(() => (shellMounted ? app.quit() : app.exit(1)), 500);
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
}

app.whenReady().then(async () => {
  registerIpcHandlers();
  const data = registerDataService();
  registerIconService(data); // protocol.handle + IPC (scheme registered above)
  registerUpdateIpc(); // auto-update (packaged builds only; SPEC M6.4)
  const overlay = registerOverlay({ createWindow: makeOverlayWindow });
  const inventory = registerInventoryIpc({
    onPickerOpen: (tier) => overlay.onOpen(tier),
    onPickerClose: () => overlay.onClose(),
    onSettings: (s) => overlay.setEnabled(s.relicOverlay),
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
  // M6.8: crafting-ingredient usage — live wiki check on boot, bundled
  // fallback when offline (default deps handle fetch + resource lookup).
  registerCraftingUsageIpc({ getItemDb: data.getItemDb });
  // Restore the stored snapshot BEFORE the window exists, so the first
  // completion query on boot already sees the saved inventory.
  await inventory.restore();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
