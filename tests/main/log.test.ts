import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  LOG_MAX_BYTES,
  copyLogTo,
  createFileLogger,
  formatLine,
  getLogPath,
  initMainLog,
  logError,
  logInfo,
  type LogIo,
} from "../../main/log";

/**
 * The logger serializes writes through an internal promise chain. Every fake
 * io below resolves immediately, so one macrotask turn drains the whole
 * chain before the test asserts.
 */
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function makeIo(overrides: Partial<LogIo> = {}) {
  const appended: Array<{ file: string; data: string }> = [];
  const renamed: Array<{ from: string; to: string }> = [];
  const io: LogIo = {
    mkdir: async () => {},
    size: async () => -1,
    append: async (file, data) => {
      appended.push({ file, data });
    },
    rename: async (from, to) => {
      renamed.push({ from, to });
    },
    ...overrides,
  };
  return { io, appended, renamed };
}

describe("formatLine", () => {
  it("is one timestamped line per entry", () => {
    const at = new Date("2026-12-10T17:31:00.000Z");
    expect(formatLine("INFO", at, "inventory", "hello")).toBe(
      "2026-12-10T17:31:00.000Z INFO [inventory] hello",
    );
    expect(formatLine("ERROR", at, "app", "boom")).toBe(
      "2026-12-10T17:31:00.000Z ERROR [app] boom",
    );
  });
});

describe("createFileLogger", () => {
  it("appends info and error lines (errors carry the stack)", async () => {
    const { io, appended } = makeIo();
    const log = createFileLogger(
      "/wfc/logs/main.log",
      io,
      () => new Date("2026-12-10T00:00:00.000Z"),
    );
    log.info("inventory", "refresh started");
    log.error("inventory", "refresh failed", new Error("HTTP 401"));
    await tick();
    expect(appended).toHaveLength(2);
    expect(appended[0]!.file).toBe("/wfc/logs/main.log");
    expect(appended[0]!.data).toBe("2026-12-10T00:00:00.000Z INFO [inventory] refresh started\n");
    expect(appended[1]!.data).toContain("ERROR [inventory] refresh failed\n");
    expect(appended[1]!.data).toContain("Error: HTTP 401"); // stack follows the message
  });

  it("keeps lines in order even when writes interleave with fast callers", async () => {
    const { io, appended } = makeIo();
    const log = createFileLogger("x.log", io);
    for (let i = 0; i < 5; i++) log.info("s", `line ${i}`);
    await tick();
    // the invariant: enqueue order survives the serialized write queue
    const numbers = appended.map((a) => Number(/line (\d)/.exec(a.data)?.[1]));
    expect(numbers).toEqual([0, 1, 2, 3, 4]);
  });

  it("rotates once the file grows past the cap", async () => {
    const { io, appended, renamed } = makeIo({ size: async () => LOG_MAX_BYTES + 1 });
    const log = createFileLogger("/wfc/logs/main.log", io);
    log.info("app", "hello");
    await tick();
    expect(renamed).toEqual([{ from: "/wfc/logs/main.log", to: "/wfc/logs/main.log.1" }]);
    expect(appended).toHaveLength(1); // the fresh line goes to the new file
  });

  it("never throws when the disk misbehaves", async () => {
    const bad: LogIo = {
      mkdir: async () => {
        throw new Error("EPERM");
      },
      size: async () => -1,
      append: async () => {},
      rename: async () => {},
    };
    const log = createFileLogger("x.log", bad);
    expect(() => log.info("app", "hello")).not.toThrow();
    expect(() => log.error("app", "boom", new Error("x"))).not.toThrow();
    await tick(); // the swallowed rejection must not become unhandled
  });
});

describe("module-level logger", () => {
  it("is a no-op until initMainLog points it at a file", async () => {
    // fresh import state assumption: earlier describes never called initMainLog,
    // so logInfo/logError before init simply do nothing and never touch fs.
    expect(() => logInfo("app", "silent")).not.toThrow();
    expect(() => logError("app", "silent")).not.toThrow();
    expect(getLogPath()).toBe("");
    // exporting before init is an explicit error, not a silent no-op
    await expect(copyLogTo("C:/out/menrva-log.txt")).rejects.toThrow(
      "the log file has not been initialized yet",
    );
  });

  it("initMainLog targets <userData>/logs/main.log and routes through it", async () => {
    const { io, appended } = makeIo();
    const file = initMainLog(
      path.join("C:", "Users", "me", "AppData", "Roaming", "Cephalon Menrva"),
      io,
    );
    expect(file.endsWith(path.join("logs", "main.log"))).toBe(true);
    expect(getLogPath()).toBe(file);
    logInfo("inventory", "routed");
    logError("inventory", "routed fail");
    await tick();
    expect(appended.map((a) => a.file)).toEqual([file, file]);
    expect(appended[0]!.data).toContain("INFO [inventory] routed");
    expect(appended[1]!.data).toContain("ERROR [inventory] routed fail");
  });
});

// Runs after the initMainLog test above: copyLogTo reads whatever the
// module-level logger currently points at.
describe("copyLogTo (Settings -> Export log…)", () => {
  it("copies the active log file to the destination", async () => {
    const reads: string[] = [];
    const writes: Array<{ dest: string; data: string }> = [];
    await copyLogTo("C:/out/menrva-log.txt", {
      read: async (file) => {
        reads.push(file);
        return "2026-12-10T00:00:00.000Z INFO [app] started\n";
      },
      write: async (dest, data) => {
        writes.push({ dest, data });
      },
    });
    expect(reads).toEqual([getLogPath()]);
    expect(writes).toEqual([
      { dest: "C:/out/menrva-log.txt", data: "2026-12-10T00:00:00.000Z INFO [app] started\n" },
    ]);
  });

  it("maps a missing log file to a human message", async () => {
    const missing = Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    await expect(
      copyLogTo("C:/out/log.txt", {
        read: async () => {
          throw missing;
        },
        write: async () => {},
      }),
    ).rejects.toThrow("no log entries have been written yet");
  });

  it("propagates other read failures untouched", async () => {
    await expect(
      copyLogTo("C:/out/log.txt", {
        read: async () => {
          throw new Error("EPERM");
        },
        write: async () => {},
      }),
    ).rejects.toThrow("EPERM");
  });
});

// The fakes above prove the queue/rotation logic; this runs the real default
// implementations (defaultIo, defaultCopyIo) against a temp directory — the
// code path packaged builds actually take.
describe("default fs-backed io (real temp dir)", () => {
  it("initMainLog writes through the real fs and copyLogTo copies for real", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "wfc-mainlog-"));
    try {
      const file = initMainLog(dir); // no io injected -> defaultIo (real mkdir/stat/append)
      logInfo("app", "first line"); // file does not exist yet -> size() takes its catch -> -1
      logError("app", "boom", new Error("x")); // second write stats the now-existing file
      logInfo("app", "ends with newline\n"); // already-terminated line: appended verbatim
      // real fs I/O settles over several event-loop turns, not one tick
      await vi.waitFor(async () => {
        expect(await readFile(file, "utf8")).toContain("ends with newline\n");
      });
      const written = await readFile(file, "utf8");
      expect(written).toContain("INFO [app] first line\n");
      expect(written).toContain("ERROR [app] boom\nError: x"); // stack follows the message
      expect(written.endsWith("ends with newline\n")).toBe(true); // no second \n bolted on
      const dest = path.join(dir, "copy.txt");
      await copyLogTo(dest); // no io injected -> defaultCopyIo (real read + write)
      expect(await readFile(dest, "utf8")).toBe(written);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
