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
  /** Yield committed, readable region contents for a process. */
  regions(pid: number): Iterable<Uint8Array>;
}
