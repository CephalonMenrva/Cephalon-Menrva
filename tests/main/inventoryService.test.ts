import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const handlers = new Map<string, (args?: unknown) => unknown>();
const sends: Array<{ channel: string; payload: unknown }> = [];
const state = {
  data: null as string | null,
  tmp: undefined as string | undefined,
  throwWeird: false,
  dialog: { canceled: false, filePaths: [] as string[] },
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
  dialog: { showOpenDialog: async () => state.dialog },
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
      state.tmp = data;
    },
    rename: async () => {
      state.data = state.tmp ?? null;
    },
  };
});

import { IPC } from "../../shared/ipcChannels";
import { registerInventoryIpc } from "../../main/inventory/service";

const filePath = (name: string) =>
  path.join(process.cwd(), "tests", "fixtures", "inventory", name);

const call = async (channel: string) =>
  (await handlers.get(channel)!.call(undefined)) as Record<string, unknown>;

describe("inventory IPC (M3.2)", () => {
  beforeEach(() => {
    handlers.clear();
    sends.length = 0;
    state.data = null;
    state.tmp = undefined;
    state.throwWeird = false;
    state.dialog = { canceled: false, filePaths: [] };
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
});
