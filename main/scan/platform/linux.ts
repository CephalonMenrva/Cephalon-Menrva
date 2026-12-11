// Linux/Proton memory scan via /proc + process_vm_readv (koffi FFI).
// Syscall boundary: excluded from unit coverage (SPEC §8); manual smoke in README.
/* v8 ignore start */

import { readdirSync, readFileSync } from "node:fs";
import koffi from "koffi";
import { yieldToEventLoop, type ScanBackend } from "./types";

const CHUNK = 1024 * 1024;
const MAX_REGION_BYTES = 128 * 1024 * 1024;

const libc = koffi.load("libc.so.6");
koffi.struct("struct iovec", { base: "void *", len: "ulong" });
const ProcessVmReadv = libc.func(
  "long process_vm_readv(int, struct iovec *, ulong, struct iovec *, ulong, ulong)",
);

interface MapRegion {
  start: number;
  end: number;
}

function parseMaps(text: string): MapRegion[] {
  const out: MapRegion[] = [];
  for (const line of text.split("\n")) {
    const m = /^([0-9a-f]+)-([0-9a-f]+)\s+(\S+)\s.*$/.exec(line);
    if (!m) continue;
    const perms = m[3];
    if (perms[0] !== "r" || perms[1] !== "w") continue; // need writable data regions
    const start = parseInt(m[1], 16);
    const end = parseInt(m[2], 16);
    if (end - start > MAX_REGION_BYTES) continue;
    out.push({ start, end });
  }
  return out;
}

export const linuxBackend: ScanBackend = {
  findProcess(names) {
    for (const dir of readdirSync("/proc")) {
      if (!/^\d+$/.test(dir)) continue;
      let name: string;
      try {
        name = readFileSync(`/proc/${dir}/comm`, "utf8").trim(); // 15-char comm limit
      } catch {
        continue; // process vanished mid-enumeration
      }
      if (names.some((n) => name.startsWith(n.slice(0, 15)))) return { pid: Number(dir), name };
    }
    return null;
  },

  async *regions(pid) {
    let regions: MapRegion[];
    try {
      regions = parseMaps(readFileSync(`/proc/${pid}/maps`, "utf8"));
    } catch {
      return; // process gone or no permission
    }
    const buf = Buffer.alloc(CHUNK);
    for (const r of regions) {
      for (let off = 0; off < r.end - r.start; off += CHUNK) {
        const len = Math.min(CHUNK, r.end - r.start - off);
        const local = { base: buf, len };
        const remote = { base: koffi.as(BigInt(r.start + off), "void *"), len };
        const n = Number(ProcessVmReadv(pid, local, 1, remote, 1, 0));
        if (n <= 0) break; // region unreadable
        yield buf.subarray(0, n);
        if (n < len) break;
        // One event-loop turn between chunks (2026-12-10 freeze fix).
        await yieldToEventLoop();
      }
    }
  },
};
