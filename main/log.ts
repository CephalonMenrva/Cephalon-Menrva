// Main-process troubleshooting log (2026-12-10): packaged builds have no
// console, so sync/import failures left no trace at all. Everything the
// inventory flow does is appended as timestamped lines to
// <userData>/logs/main.log. Deliberately tiny: a serialized write queue
// (lines stay in order), one rotated .1 backup so a chatty failure loop
// cannot fill the disk, and every fs hiccup swallowed — logging must never
// take the app down. Unit-testable through the injected LogIo.

import { appendFile, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export interface LogIo {
  mkdir(dir: string): Promise<void>;
  /** Byte size of a file, or -1 when it does not exist yet. */
  size(file: string): Promise<number>;
  append(file: string, data: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
}

export interface Logger {
  info(scope: string, message: string): void;
  /** `err` is appended as message + stack when it is an Error. */
  error(scope: string, message: string, err?: unknown): void;
}

export const LOG_MAX_BYTES = 512 * 1024;

const defaultIo: LogIo = {
  mkdir: async (dir) => {
    await mkdir(dir, { recursive: true });
  },
  size: async (file) => {
    try {
      return (await stat(file)).size;
    } catch {
      return -1;
    }
  },
  append: async (file, data) => {
    await appendFile(file, data, "utf8");
  },
  rename,
};

/** `2026-12-10T17:31:00.000Z INFO  [inventory] message` — one entry per line
 *  (error stacks are the only exception: they continue untimestamped). */
export function formatLine(
  level: "INFO" | "ERROR",
  at: Date,
  scope: string,
  message: string,
): string {
  return `${at.toISOString()} ${level} [${scope}] ${message}`;
}

export function createFileLogger(
  file: string,
  io: LogIo = defaultIo,
  now: () => Date = () => new Date(),
): Logger {
  // Promise chain, not parallel appends: interleaved writes would garble
  // multi-line stacks and break the rotation check.
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (line: string): void => {
    queue = queue
      .then(async () => {
        await io.mkdir(path.dirname(file));
        if ((await io.size(file)) > LOG_MAX_BYTES) await io.rename(file, `${file}.1`);
        await io.append(file, line.endsWith("\n") ? line : `${line}\n`);
      })
      .catch(() => {
        // best effort: a full/unwritable disk must never crash the app
      });
  };
  return {
    info: (scope, message) => enqueue(formatLine("INFO", now(), scope, message)),
    error: (scope, message, err) => {
      const detail =
        err instanceof Error && err.stack ? `${message}\n${err.stack}` : `${message}`;
      enqueue(formatLine("ERROR", now(), scope, detail));
    },
  };
}

// Module-level active logger: a no-op until main.ts calls initMainLog(), so
// unit tests and early boot never touch the disk.
const noop: Logger = { info: () => {}, error: () => {} };
let active: Logger = noop;
let activePath = "";

/** Point the global logger at <userDataDir>/logs/main.log; returns the path. */
export function initMainLog(userDataDir: string, io?: LogIo): string {
  activePath = path.join(userDataDir, "logs", "main.log");
  active = createFileLogger(activePath, io);
  return activePath;
}

export function getLogPath(): string {
  return activePath;
}

/** fs bits used by copyLogTo — injectable so the export path is unit-testable. */
export interface LogCopyIo {
  read(file: string): Promise<string>;
  write(dest: string, data: string): Promise<void>;
}

const defaultCopyIo: LogCopyIo = {
  read: (file) => readFile(file, "utf8"),
  write: async (dest, data) => {
    await writeFile(dest, data, "utf8");
  },
};

/**
 * Copy the active log file to `dest` (Settings -> "Export log…"): the whole
 * point is a file the user can attach to a bug report. Reading a file that
 * the write queue is still appending to is fine — the snapshot simply may
 * miss the very last line. Throws when the log was never initialized or not
 * a single entry landed yet; the IPC handler turns that into an error result.
 */
export async function copyLogTo(dest: string, io: LogCopyIo = defaultCopyIo): Promise<void> {
  const file = getLogPath();
  if (file === "") throw new Error("the log file has not been initialized yet");
  let text: string;
  try {
    text = await io.read(file);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT")
      throw new Error("no log entries have been written yet", { cause: err });
    throw err;
  }
  await io.write(dest, text);
}

export const logInfo = (scope: string, message: string): void => active.info(scope, message);

export const logError = (scope: string, message: string, err?: unknown): void =>
  active.error(scope, message, err);
