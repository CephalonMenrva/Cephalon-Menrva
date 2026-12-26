import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppSettings } from "../../shared/api";

const handlers = new Map<string, (args?: unknown) => unknown>();
const sends: Array<{ channel: string; payload: unknown }> = [];
const state = {
  data: null as string | null,
  tmp: undefined as string | undefined,
  throwWeird: false,
  throwErr: false,
  dialog: { canceled: false, filePaths: [] as string[] },
  saveDialog: { canceled: false, filePath: "C:/out/snap.json" } as {
    canceled: boolean;
    filePath: string | undefined;
  },
};

vi.mock("electron", () => ({
  app: { getPath: () => "/tmp/wfc-test" },
  BrowserWindow: {
    getAllWindows: () => [
      {
        webContents: {
          send: (...a: unknown[]) => {
            sends.push({ channel: a[0] as string, payload: a[1] });
          },
        },
      },
    ],
  },
  dialog: {
    showOpenDialog: async () => state.dialog,
    showSaveDialog: async () => state.saveDialog,
  },
  ipcMain: {
    handle: (channel: string, handler: (args?: unknown) => unknown) => {
      handlers.set(channel, handler);
    },
  },
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    // userData paths are virtual; import paths hit the real fixture files.
    readFile: async (p: string) => {
      if (p.includes("wfc-test")) {
        if (p.endsWith(".tmp")) {
          if (state.tmp === undefined) throw new Error("ENOENT");
          return Buffer.from(state.tmp);
        }
        if (state.data === null) throw new Error("ENOENT");
        return Buffer.from(state.data);
      }
      return actual.readFile(p);
    },
    writeFile: async (_p: string, data: string) => {
      if (state.throwWeird) throw "boom";
      if (state.throwErr) throw new Error("EACCES denied");
      state.tmp = data;
    },
    rename: async () => {
      state.data = state.tmp ?? null;
    },
    rm: async (p: string) => {
      if (p.includes("wfc-test")) {
        state.data = null;
        state.tmp = undefined;
        return;
      }
      return actual.rm(p);
    },
  };
});

// Keep logging hermetic in tests: the real logger writes to disk once
// initMainLog() has run.
vi.mock("../../main/log", () => ({
  logInfo: () => undefined,
  logError: () => undefined,
}));

import { IPC } from "../../shared/ipcChannels";
import { registerInventoryIpc } from "../../main/inventory/service";

const filePath = (name: string) => path.join(process.cwd(), "tests", "fixtures", "inventory", name);

const call = async (channel: string, arg?: unknown) =>
  (await handlers.get(channel)!.call(undefined, undefined, arg)) as Record<string, unknown>;

describe("inventory IPC (M3.2)", () => {
  beforeEach(() => {
    handlers.clear();
    sends.length = 0;
    state.data = null;
    state.tmp = undefined;
    state.throwWeird = false;
    state.throwErr = false;
    state.dialog = { canceled: false, filePaths: [] };
    state.saveDialog = { canceled: false, filePath: "C:/out/snap.json" };
    registerInventoryIpc();
  });

  it("status starts as none when nothing is stored", async () => {
    expect(await call(IPC.INVENTORY_GET_STATUS)).toEqual({ kind: "none" });
  });

  it("corrupt stored file -> status none (quarantined, never crashes)", async () => {
    state.data = "{oops";
    expect(await call(IPC.INVENTORY_GET_STATUS)).toEqual({ kind: "none" });
  });

  it("canceled dialog leaves status alone", async () => {
    state.dialog = { canceled: true, filePaths: [] };
    expect(await call(IPC.INVENTORY_IMPORT_FILE)).toEqual({ kind: "canceled" });
  });

  it("imports the fixture and persists + broadcasts it", async () => {
    state.dialog = { canceled: false, filePaths: [filePath("inventory-sample.json")] };
    const result = await call(IPC.INVENTORY_IMPORT_FILE);
    expect(result).toMatchObject({
      kind: "imported",
      items: 8,
      path: filePath("inventory-sample.json"),
    });
    expect(sends).toEqual([{ channel: IPC.INVENTORY_STATUS_UPDATED, payload: result }]);
    // same registration: status handler sees the in-memory state (loaded guard)
    expect(await call(IPC.INVENTORY_GET_STATUS)).toMatchObject({ kind: "imported", items: 8 });
    // round trip: a fresh registration re-reads what the import wrote
    handlers.clear();
    registerInventoryIpc();
    expect(await call(IPC.INVENTORY_GET_STATUS)).toMatchObject({ kind: "imported", items: 8 });
  });

  it("getInventory exposes the loaded snapshot to the completion engine", async () => {
    handlers.clear();
    state.data = null; // fresh disk: nothing loaded yet
    const access = registerInventoryIpc();
    expect(access.getInventory()).toBeNull();
    state.dialog = { canceled: false, filePaths: [filePath("inventory-sample.json")] };
    await call(IPC.INVENTORY_IMPORT_FILE);
    const inv = access.getInventory();
    expect(inv).not.toBeNull();
    expect(inv!.entries.size).toBe(8);
    expect(inv!.fetchedAt).toBeTruthy();
  });

  it("non-Error save failure -> error status via String(err)", async () => {
    state.throwWeird = true;
    state.dialog = { canceled: false, filePaths: [filePath("inventory-sample.json")] };
    const result = await call(IPC.INVENTORY_IMPORT_FILE);
    expect(result).toMatchObject({ kind: "error", message: "boom" });
  });

  it("bad file -> error status, also broadcast", async () => {
    state.dialog = { canceled: false, filePaths: [filePath("broken.json")] };
    const result = await call(IPC.INVENTORY_IMPORT_FILE);
    expect(result).toMatchObject({ kind: "error", message: /not valid JSON/ });
    expect(sends[0]?.payload).toMatchObject({ kind: "error" });
  });

  it("restore() pre-loads the stored snapshot before any IPC call", async () => {
    handlers.clear();
    const inv = {
      fetchedAt: "2026-12-01T00:00:00Z",
      accountId: "acc",
      entries: [["/Lotus/Powersuits/Ninja/Ninja", { count: 1, level: 30, mastered: true }]],
      rawPath: "memory-scan",
    };
    state.data = JSON.stringify(inv);
    const access = registerInventoryIpc();
    await access.restore();
    await access.restore(); // idempotent
    expect(access.getInventory()?.entries.size).toBe(1);
    expect(await call(IPC.INVENTORY_GET_STATUS)).toMatchObject({ kind: "imported", items: 1 });
  });

  it("export with nothing loaded -> error", async () => {
    expect(await call(IPC.INVENTORY_EXPORT)).toMatchObject({
      kind: "error",
      message: /no inventory loaded/,
    });
  });

  it("export dialog cancel -> canceled (empty path counts as cancel too)", async () => {
    state.dialog = { canceled: false, filePaths: [filePath("inventory-sample.json")] };
    await call(IPC.INVENTORY_IMPORT_FILE);
    state.saveDialog = { canceled: true, filePath: undefined };
    expect(await call(IPC.INVENTORY_EXPORT)).toEqual({ kind: "canceled" });
    state.saveDialog = { canceled: false, filePath: undefined };
    expect(await call(IPC.INVENTORY_EXPORT)).toEqual({ kind: "canceled" });
    state.saveDialog = { canceled: false, filePath: "" };
    expect(await call(IPC.INVENTORY_EXPORT)).toEqual({ kind: "canceled" });
  });

  it("export writes a re-importable snapshot", async () => {
    state.dialog = { canceled: false, filePaths: [filePath("inventory-sample.json")] };
    await call(IPC.INVENTORY_IMPORT_FILE);
    const result = await call(IPC.INVENTORY_EXPORT);
    expect(result).toEqual({ kind: "exported", path: "C:/out/snap.json", items: 8 });
    const snap = JSON.parse(state.tmp ?? "{}") as { entries: unknown[]; fetchedAt: string };
    expect(snap.entries).toHaveLength(8);
    expect(snap.fetchedAt).toBeTruthy();
  });

  it("export save failure -> error via String(err)", async () => {
    state.dialog = { canceled: false, filePaths: [filePath("inventory-sample.json")] };
    await call(IPC.INVENTORY_IMPORT_FILE);
    state.throwWeird = true;
    expect(await call(IPC.INVENTORY_EXPORT)).toMatchObject({ kind: "error", message: "boom" });
  });

  it("export save failure with a real Error -> err.message", async () => {
    state.dialog = { canceled: false, filePaths: [filePath("inventory-sample.json")] };
    await call(IPC.INVENTORY_IMPORT_FILE);
    state.throwErr = true;
    expect(await call(IPC.INVENTORY_EXPORT)).toMatchObject({
      kind: "error",
      message: "EACCES denied",
    });
  });

  // Settings "Clear cache": wipe disk + memory snapshot, broadcast none.
  it("clear wipes the stored snapshot and broadcasts none", async () => {
    state.dialog = { canceled: false, filePaths: [filePath("inventory-sample.json")] };
    await call(IPC.INVENTORY_IMPORT_FILE);
    expect(state.data).not.toBeNull();
    const result = await call(IPC.INVENTORY_CLEAR);
    expect(result).toEqual({ kind: "none" });
    expect(state.data).toBeNull();
    expect(sends.at(-1)).toEqual({
      channel: IPC.INVENTORY_STATUS_UPDATED,
      payload: { kind: "none" },
    });
  });

  it("clear resets getInventory and later status reads stay none", async () => {
    handlers.clear();
    const access = registerInventoryIpc();
    state.dialog = { canceled: false, filePaths: [filePath("inventory-sample.json")] };
    await call(IPC.INVENTORY_IMPORT_FILE);
    expect(access.getInventory()).not.toBeNull();
    await call(IPC.INVENTORY_CLEAR);
    expect(access.getInventory()).toBeNull();
    // loaded guard: a wiped snapshot is never re-read from disk
    expect(await call(IPC.INVENTORY_GET_STATUS)).toEqual({ kind: "none" });
  });

  it("clearing with nothing stored is a harmless no-op", async () => {
    expect(await call(IPC.INVENTORY_CLEAR)).toEqual({ kind: "none" });
    expect(state.data).toBeNull();
  });
});

const AUTHZ_REGIONS = Array.from({ length: 3 }, () =>
  Buffer.from("?accountId=" + "a".repeat(24) + "&nonce=111\u0000", "latin1"),
);

// login.php's response shape (2026.12.08.23.26): the query string is often
// already gone from memory by scan time, but this response stays for the
// session and carries everything needed to rebuild the auth string.
const LOGIN_ID = "b".repeat(24);
const LOGIN_NONCE = "4294967296123456789";
const LOGIN_CHUNK = Buffer.from(
  `{"Groups":[],"Nonce":${LOGIN_NONCE},"BuildLabel":"2026.12.08.23.26/abc",` +
    `"pad":"${"x".repeat(700)}","id":"${LOGIN_ID}","TwitchAuthToken":"t"}`,
  "latin1",
);

function makeScanDeps(opts?: {
  backend?: {
    findProcess: (n: string[]) => unknown;
    regions: (pid: number) => Iterable<Uint8Array> | AsyncIterable<Uint8Array>;
  } | null;
  fetchText?: string | null;
  profileText?: string | null;
}) {
  const fetchedUrls: string[] = [];
  let regionsCalls = 0;
  const backend =
    opts?.backend === undefined
      ? {
          findProcess: () => ({ pid: 4242, name: "Warframe.x64.exe" }),
          *regions() {
            regionsCalls++;
            yield* AUTHZ_REGIONS;
          },
        }
      : opts.backend;
  const deps = {
    loadBackend: () => backend,
    fetchImpl: async (url: string) => {
      fetchedUrls.push(url);
      if (opts?.fetchText === null) return { ok: false, status: 401, text: async () => "" };
      return {
        ok: true,
        status: 200,
        text: async () => opts?.fetchText ?? '{"ItemLevels":[{"ItemTypeSA":"/x","Level":30}]}',
      };
    },
    readProfile: async () => opts?.profileText ?? null,
    eePath: () => null, // login watcher stays inert unless a test opts in (M6.2)
  };
  return { deps, fetchedUrls, regionsCallCount: () => regionsCalls };
}

describe("inventory refresh via memory scan (M3.3)", () => {
  beforeEach(() => {
    handlers.clear();
    sends.length = 0;
    state.data = null;
    state.tmp = undefined;
    state.throwWeird = false;
    state.throwErr = false;
  });

  const register = (deps: unknown) => registerInventoryIpc(deps as never);

  it("refuses without consent", async () => {
    register(makeScanDeps().deps);
    expect(await call(IPC.INVENTORY_REFRESH)).toEqual({ kind: "needs-consent" });
  });

  it("game closed is a benign status, not an error (2026-12-10)", async () => {
    register(
      makeScanDeps({
        backend: { findProcess: () => null, regions: function* () {} },
      }).deps,
    );
    await call(IPC.SETTINGS_SET, { scanConsent: true });
    const r = await call(IPC.INVENTORY_REFRESH);
    expect(r).toEqual({ kind: "game-closed" });
    // it still broadcasts, so the status bar can say "Warframe not running"
    expect(sends.at(-1)?.payload).toEqual({ kind: "game-closed" });
  });

  it("scans, fetches with the deduped authz and stores the snapshot", async () => {
    const sd = makeScanDeps();
    register(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true });
    const r = await call(IPC.INVENTORY_REFRESH);
    expect(r).toMatchObject({ kind: "imported", items: 1, path: "memory-scan" });
    expect(sd.fetchedUrls[0]).toContain(`inventory.php?accountId=${"a".repeat(24)}&nonce=111`);
    // authz is cached for the lifetime of the game process: no second scan
    await call(IPC.INVENTORY_REFRESH);
    expect(sd.regionsCallCount()).toBe(1);
    expect(sd.fetchedUrls).toHaveLength(2);
  });

  // 2026-12-10 freeze fix: the walk is async now (the event loop keeps
  // turning), but it still takes seconds on a loaded game — the UI must hear
  // about the transient state, not only the end result.
  it("broadcasts a scanning status while the walk runs", async () => {
    const sd = makeScanDeps();
    register(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true });
    await call(IPC.INVENTORY_REFRESH);
    const kinds = sends.map((s) => (s.payload as { kind?: string }).kind);
    expect(kinds).toContain("scanning");
    expect(kinds.indexOf("scanning")).toBeLessThan(kinds.indexOf("imported"));
  });

  it("no authz in memory -> error, and the cache is dropped on failure", async () => {
    let regionsYielded = 0;
    const backend = {
      findProcess: () => ({ pid: 4242, name: "x" }),
      *regions() {
        regionsYielded++;
        if (regionsYielded === 1) yield* AUTHZ_REGIONS;
        else yield Buffer.from("nothing", "latin1"); // garbage on the retry
      },
    };
    const sd = makeScanDeps({ backend, fetchText: null });
    register(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true });
    const r = await call(IPC.INVENTORY_REFRESH); // succeeds scan, fails fetch
    expect(r).toMatchObject({ kind: "error", message: /HTTP 401/ });
    const r2 = await call(IPC.INVENTORY_REFRESH); // cache cleared -> rescans -> none
    expect(r2).toMatchObject({ kind: "error", message: "no auth string found in game memory" });
  });

  it("rebuilds the auth string from a login response when the query string is gone", async () => {
    const sd = makeScanDeps({
      backend: {
        findProcess: () => ({ pid: 4242, name: "Warframe.x64.exe" }),
        *regions() {
          yield LOGIN_CHUNK;
        },
      },
    });
    register(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true });
    const r = await call(IPC.INVENTORY_REFRESH);
    expect(r).toMatchObject({ kind: "imported", items: 1, path: "memory-scan" });
    expect(sd.fetchedUrls[0]).toContain(`inventory.php?accountId=${LOGIN_ID}&nonce=${LOGIN_NONCE}`);
  });

  it("prefers the query-string auth over a login-response rebuild", async () => {
    const sd = makeScanDeps({
      backend: {
        findProcess: () => ({ pid: 4242, name: "Warframe.x64.exe" }),
        *regions() {
          yield LOGIN_CHUNK;
          yield* AUTHZ_REGIONS;
        },
      },
    });
    register(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true });
    const r = await call(IPC.INVENTORY_REFRESH);
    expect(r).toMatchObject({ kind: "imported", path: "memory-scan" });
    expect(sd.fetchedUrls[0]).toContain(`inventory.php?accountId=${"a".repeat(24)}&nonce=111`);
    expect(sd.fetchedUrls[0]).not.toContain(LOGIN_NONCE);
  });

  it("unsupported platform -> error", async () => {
    register(makeScanDeps({ backend: null }).deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true });
    expect(await call(IPC.INVENTORY_REFRESH)).toMatchObject({
      kind: "error",
      message: /not supported/,
    });
  });

  it("uses the builtin profile when the hot-fix file is missing or broken", async () => {
    const sd = makeScanDeps({ profileText: "{broken" });
    register(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true });
    expect(await call(IPC.INVENTORY_REFRESH)).toMatchObject({ kind: "imported" });
  });

  it("non-Error save failure during refresh -> error via String(err)", async () => {
    register(makeScanDeps().deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true });
    state.throwWeird = true;
    expect(await call(IPC.INVENTORY_REFRESH)).toMatchObject({ kind: "error", message: "boom" });
  });
});

describe("settings IPC (M3.3)", () => {
  beforeEach(() => {
    handlers.clear();
    sends.length = 0;
    state.data = null;
    state.tmp = undefined;
    state.throwWeird = false;
    state.throwErr = false;
    registerInventoryIpc({
      loadBackend: () => null,
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => "{}" }),
      readProfile: async () => null,
      eePath: () => null,
    });
  });

  it("defaults when nothing is stored", async () => {
    expect(await call(IPC.SETTINGS_GET)).toEqual({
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
    });
  });

  it("persists updates and survives a fresh registration", async () => {
    await call(IPC.SETTINGS_SET, {
      scanConsent: true,
      refreshMinutes: 30,
      relicOverlay: false,
      relicOverlayFilter: "pinned-first",
      relicOverlayEra: "Neo",
      overlayHotkey: "CommandOrControl+Alt+K",
      backgroundOverlay: true,
      iconPrefetchAsked: true,
      welcomeAsked: true,
      gridRings: false,
      colorBlindRings: true,
    });
    handlers.clear();
    registerInventoryIpc({
      loadBackend: () => null,
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => "{}" }),
      readProfile: async () => null,
      eePath: () => null,
    });
    expect(await call(IPC.SETTINGS_GET)).toEqual({
      scanConsent: true,
      refreshMinutes: 30,
      relicOverlay: false,
      relicOverlayFilter: "pinned-first",
      relicOverlayEra: "Neo",
      overlayHotkey: "CommandOrControl+Alt+K",
      backgroundOverlay: true,
      iconPrefetchAsked: true,
      welcomeAsked: true,
      gridRings: false,
      colorBlindRings: true,
    });
  });

  it("garbage partial updates are ignored / sanitized", async () => {
    expect(await call(IPC.SETTINGS_SET, "not-an-object")).toMatchObject({
      scanConsent: false,
    });
    expect(await call(IPC.SETTINGS_SET, null)).toMatchObject({ scanConsent: false });
    expect(await call(IPC.SETTINGS_SET, { scanConsent: "yes" })).toMatchObject({
      scanConsent: false,
    });
    expect(await call(IPC.SETTINGS_SET, { relicOverlay: "on" })).toMatchObject({
      relicOverlay: true, // junk ignored: keeps current value
    });
    expect(await call(IPC.SETTINGS_SET, { relicOverlayFilter: "starred" })).toMatchObject({
      relicOverlayFilter: "all", // junk sanitized to the default
    });
    expect(await call(IPC.SETTINGS_SET, { relicOverlayEra: "gold" })).toMatchObject({
      relicOverlayEra: "auto", // junk sanitized to the default
    });
    expect(await call(IPC.SETTINGS_SET, { overlayHotkey: "Ctrl+Shift+Space" })).toMatchObject({
      overlayHotkey: "CommandOrControl+Alt+Space", // not a token: default
    });
    expect(await call(IPC.SETTINGS_SET, { overlayHotkey: 42 })).toMatchObject({
      overlayHotkey: "CommandOrControl+Alt+Space", // junk sanitized to the default
    });
    expect(await call(IPC.SETTINGS_SET, { backgroundOverlay: "yes" })).toMatchObject({
      backgroundOverlay: false, // junk ignored: keeps current value (default off)
    });
    expect(await call(IPC.SETTINGS_SET, { backgroundOverlay: true })).toMatchObject({
      backgroundOverlay: true,
    });
    expect(await call(IPC.SETTINGS_SET, { iconPrefetchAsked: "yes" })).toMatchObject({
      iconPrefetchAsked: false, // junk ignored: keeps current value
    });
    expect(await call(IPC.SETTINGS_SET, { welcomeAsked: "yes" })).toMatchObject({
      welcomeAsked: false, // junk ignored: keeps current value
    });
    expect(await call(IPC.SETTINGS_SET, { gridRings: "yes" })).toMatchObject({
      gridRings: true, // junk ignored: keeps current value
    });
    expect(await call(IPC.SETTINGS_SET, { colorBlindRings: "yes" })).toMatchObject({
      colorBlindRings: false, // junk ignored: keeps current value
    });
  });

  it("stored junk relicOverlay/iconPrefetchAsked fall back to the default", async () => {
    state.data = JSON.stringify({
      scanConsent: false,
      refreshMinutes: 5,
      relicOverlay: "yes",
      relicOverlayFilter: "starred",
      relicOverlayEra: "gold",
      iconPrefetchAsked: 7,
      welcomeAsked: 7,
      gridRings: "nope",
      colorBlindRings: "nope",
    });
    handlers.clear();
    registerInventoryIpc({
      loadBackend: () => null,
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => "{}" }),
      readProfile: async () => null,
      eePath: () => null,
    });
    expect(await call(IPC.SETTINGS_GET)).toMatchObject({
      relicOverlay: true,
      relicOverlayFilter: "all",
      relicOverlayEra: "auto",
      iconPrefetchAsked: false,
      welcomeAsked: false,
      gridRings: true,
      colorBlindRings: false,
    });
  });

  it("stored junk refreshMinutes is sanitized on load (5-min floor policy)", async () => {
    state.data = JSON.stringify({ scanConsent: true, refreshMinutes: 999 });
    handlers.clear();
    registerInventoryIpc({
      loadBackend: () => null,
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => "{}" }),
      readProfile: async () => null,
      eePath: () => null,
    });
    expect(await call(IPC.SETTINGS_GET)).toMatchObject({ scanConsent: true, refreshMinutes: 10 });
  });

  it("stored junk scanConsent falls back to false", async () => {
    state.data = JSON.stringify({ scanConsent: "yes please", refreshMinutes: 5 });
    handlers.clear();
    registerInventoryIpc({
      loadBackend: () => null,
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => "{}" }),
      readProfile: async () => null,
      eePath: () => null,
    });
    expect(await call(IPC.SETTINGS_GET)).toMatchObject({ scanConsent: false, refreshMinutes: 5 });
  });
});

describe("auto-refresh timer (M3.3)", () => {
  beforeEach(() => {
    handlers.clear();
    sends.length = 0;
    state.data = null;
    state.tmp = undefined;
    state.throwWeird = false;
    state.throwErr = false;
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("refreshes on the picker interval and re-arms after each tick", async () => {
    const sd = makeScanDeps();
    registerInventoryIpc(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: 5 });
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sd.fetchedUrls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sd.fetchedUrls).toHaveLength(2);
  });

  it("never arms while consent is off or the interval is off", async () => {
    const sd = makeScanDeps();
    registerInventoryIpc(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: false, refreshMinutes: 5 });
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(sd.fetchedUrls).toHaveLength(0);
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: "off" });
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(sd.fetchedUrls).toHaveLength(0);
  });

  it("stop() clears the pending timer so nothing fires afterwards", async () => {
    const sd = makeScanDeps();
    const access = registerInventoryIpc(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: 5 });
    access.stop(); // timer is pending here -> clearTimeout branch
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(sd.fetchedUrls).toHaveLength(0);
  });

  it("changing the interval replaces the pending timer", async () => {
    const sd = makeScanDeps();
    registerInventoryIpc(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: 5 });
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: 10 });
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sd.fetchedUrls).toHaveLength(0); // old 5-min timer was cleared
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sd.fetchedUrls).toHaveLength(1);
  });

  it("a failing tick does not kill the schedule", async () => {
    const sd = makeScanDeps({ fetchText: null }); // every fetch -> HTTP 401
    registerInventoryIpc(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: 5 });
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sends.at(-1)?.payload).toMatchObject({ kind: "error" });
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sd.fetchedUrls).toHaveLength(4); // 2 ticks x both hosts still attempted
  });
});

const LOGIN_LINE = "2026-12-03 10:00:00.123 GMT+0 Sys [Info]: MainMenu::LoginDone result=true\n";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("EE.log login watcher (M6.2)", () => {
  beforeEach(() => {
    handlers.clear();
    sends.length = 0;
    state.data = null;
    state.tmp = undefined;
    state.throwWeird = false;
    state.throwErr = false;
  });

  const withEe = (sd: ReturnType<typeof makeScanDeps>, read: () => string | null) =>
    registerInventoryIpc({
      ...sd.deps,
      eePath: () => "EE.log",
      eeFs: { read },
      eeIntervalMs: 1,
    } as never);

  it("login line refreshes the inventory when consent is on", async () => {
    let ee = LOGIN_LINE; // a login from a previous session is already in the log
    const sd = makeScanDeps();
    const access = withEe(sd, () => ee);
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: "off" });
    await sleep(30);
    expect(sd.fetchedUrls).toHaveLength(0); // tail starts at EOF
    ee += LOGIN_LINE; // the actual login while the app was running
    await sleep(30);
    expect(sd.fetchedUrls).toHaveLength(1);
    expect(sends.at(-1)?.payload).toMatchObject({ kind: "imported", path: "memory-scan" });
    access.stop();
  });

  it("consent gates the watcher; toggling re-arms it", async () => {
    let ee = "";
    const sd = makeScanDeps();
    const access = withEe(sd, () => ee);
    await call(IPC.SETTINGS_SET, { refreshMinutes: "off" }); // consent still off
    ee += LOGIN_LINE;
    await sleep(30);
    expect(sd.fetchedUrls).toHaveLength(0);
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: "off" });
    ee += LOGIN_LINE;
    await sleep(30);
    expect(sd.fetchedUrls).toHaveLength(1);
    await call(IPC.SETTINGS_SET, { scanConsent: false, refreshMinutes: "off" });
    ee += LOGIN_LINE;
    await sleep(30);
    expect(sd.fetchedUrls).toHaveLength(1); // disarmed
    access.stop();
  });

  it("unrelated settings writes do not restart the watcher (2026-12-21 race)", async () => {
    // Every watcher restart re-seeds the tail at EOF, silently skipping lines
    // written in the gap — era-chip-class settings writes used to trigger one.
    const ee = "";
    let reads = 0;
    const sd = makeScanDeps();
    const access = registerInventoryIpc({
      ...sd.deps,
      eePath: () => "EE.log",
      eeFs: {
        read: () => {
          reads++;
          return ee;
        },
      },
      eeIntervalMs: 5_000, // no poll inside the test: only the seed reads count
    } as never);
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: "off" });
    expect(reads).toBe(1); // the EOF seed of the armed watcher
    await call(IPC.SETTINGS_SET, { relicOverlayFilter: "pinned-first" });
    await call(IPC.SETTINGS_SET, { gridRings: false });
    expect(reads).toBe(1); // no re-arm -> no re-seed -> no lines skipped
    await call(IPC.SETTINGS_SET, { scanConsent: false, refreshMinutes: "off" });
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: "off" });
    expect(reads).toBe(2); // a real consent toggle still re-arms
    access.stop();
  });

  it("picker open/close events pass through to the overlay hooks (M6.3)", async () => {
    let ee = "";
    const opens: Array<string | null> = [];
    let closes = 0;
    const focus: boolean[] = [];
    const settingsSeen: AppSettings[] = [];
    const sd = makeScanDeps();
    const access = registerInventoryIpc({
      ...sd.deps,
      eePath: () => "EE.log",
      eeFs: { read: () => ee },
      eeIntervalMs: 1,
      onPickerOpen: (t) => opens.push(t),
      onPickerClose: () => closes++,
      onGameFocus: (f) => focus.push(f),
      onSettings: (s) => settingsSeen.push(s),
    } as never);
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: "off" });
    ee +=
      'missionInfo: activeMissionTag = "VOIDT4"\nThemedProjectionManager.lua: LoadingCompleteEnd\n';
    await sleep(30);
    expect(opens).toEqual(["Axi"]);
    ee += "InitMapping for all devices with bindings\n"; // inside the real-clock entry window
    await sleep(30);
    expect(closes).toBe(0); // entry echo suppressed (guards unit-tested in eeLogPicker)
    ee += "43.570 Sys [Info]: WM_ACTIVATEAPP 0\n"; // game loses focus (2026-12-21)
    await sleep(30);
    expect(focus).toEqual([false]);
    expect(settingsSeen.at(-1)).toMatchObject({
      scanConsent: true,
      refreshMinutes: "off",
      relicOverlay: true,
    });
    access.stop();
  });

  it("button and login share one in-flight refresh", async () => {
    const sd = makeScanDeps();
    registerInventoryIpc(sd.deps);
    await call(IPC.SETTINGS_SET, { scanConsent: true, refreshMinutes: "off" });
    const p1 = call(IPC.INVENTORY_REFRESH);
    const p2 = call(IPC.INVENTORY_REFRESH);
    await Promise.all([p1, p2]);
    expect(sd.fetchedUrls).toHaveLength(1); // deduped, not two scans
  });
});

describe("startup fetch (2026-12-05 bug: restart while the game is open)", () => {
  beforeEach(() => {
    handlers.clear();
    sends.length = 0;
    state.data = null;
    state.tmp = undefined;
    state.throwWeird = false;
    state.throwErr = false;
  });

  // Settings stored before registration: simulates a real app restart, where
  // settings.json already exists when registerInventoryIpc runs.
  const registerWithStoredSettings = (stored: string, deps: unknown): void => {
    state.data = stored;
    handlers.clear();
    registerInventoryIpc(deps as never);
  };

  it("fetches once at startup when consent is granted and the game is running", async () => {
    const sd = makeScanDeps();
    registerWithStoredSettings(JSON.stringify({ scanConsent: true, refreshMinutes: 5 }), sd.deps);
    await sleep(30);
    expect(sd.fetchedUrls).toHaveLength(1);
    expect(sends.at(-1)?.payload).toMatchObject({ kind: "imported", path: "memory-scan" });
  });

  it("stays silent without consent, even with the game running", async () => {
    const sd = makeScanDeps();
    registerWithStoredSettings(JSON.stringify({ scanConsent: false, refreshMinutes: 5 }), sd.deps);
    await sleep(30);
    expect(sd.fetchedUrls).toHaveLength(0);
    expect(sends).toHaveLength(0);
  });

  it("stays silent when auto-refresh is off (user opted out of touching the game)", async () => {
    const sd = makeScanDeps();
    registerWithStoredSettings(
      JSON.stringify({ scanConsent: true, refreshMinutes: "off" }),
      sd.deps,
    );
    await sleep(30);
    expect(sd.fetchedUrls).toHaveLength(0);
    expect(sends).toHaveLength(0);
  });

  it("stays silent when the game is not running — no error over a good snapshot", async () => {
    const sd = makeScanDeps({ backend: { findProcess: () => null, regions: function* () {} } });
    registerWithStoredSettings(JSON.stringify({ scanConsent: true, refreshMinutes: 5 }), sd.deps);
    await sleep(30);
    expect(sd.fetchedUrls).toHaveLength(0);
    expect(sends).toHaveLength(0); // nothing broadcast: a cold start must not alarm
  });

  it("a throwing process check never crashes startup", async () => {
    const sd = makeScanDeps({
      backend: {
        findProcess: () => {
          throw new Error("FFI exploded");
        },
        regions: function* () {},
      },
    });
    registerWithStoredSettings(JSON.stringify({ scanConsent: true, refreshMinutes: 5 }), sd.deps);
    await sleep(30);
    expect(sd.fetchedUrls).toHaveLength(0);
    expect(sends).toHaveLength(0);
  });
});
