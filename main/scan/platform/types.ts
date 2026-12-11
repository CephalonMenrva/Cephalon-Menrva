// Platform scan contract. Everything below this interface (byte scanning,
// dedup) is pure + unit-tested in main/scan/extract.ts; implementations here
// only enumerate readable memory regions of a pid.

export interface ProcessInfo {
  pid: number;
  name: string;
}

export interface ScanBackend {
  /** First process whose name matches one of `names` (case-insensitive). */
  findProcess(names: string[]): ProcessInfo | null;
  /** Yield committed, readable region contents for a process. Async on
   *  purpose: implementations await `yieldToEventLoop()` between chunks so a
   *  multi-GiB walk never blocks the Electron main process (2026-12-10:
   *  the sync stream froze the whole app for minutes during a scan). */
  regions(pid: number): AsyncIterable<Uint8Array>;
}

/**
 * Let the event loop breathe. Every blocking FFI read (VirtualQueryEx /
 * ReadProcessMemory / process_vm_readv) happens chunk by chunk; awaiting this
 * between chunks keeps IPC, rendering acks and window messages flowing while
 * the walk runs.
 */
export function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}
