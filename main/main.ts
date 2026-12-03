import { app, BrowserWindow, ipcMain } from "electron";
import path from "node:path";
import { IPC } from "../shared/ipcChannels";

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const SMOKE = process.env.WFC_SMOKE === "1";

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    title: "WFCompletionist",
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
      console.log("[smoke] renderer loaded");
      setTimeout(() => app.quit(), 500);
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
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
