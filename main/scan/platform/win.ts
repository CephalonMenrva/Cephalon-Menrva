// Windows memory scan via kernel32 (koffi FFI). This is the syscall boundary:
// excluded from unit coverage (SPEC §8) and verified by the manual smoke
// procedure in README ("Inventory scan smoke test").
/* v8 ignore start */

import koffi from "koffi";
import { yieldToEventLoop, type ScanBackend } from "./types";

const PROCESS_QUERY_INFORMATION = 0x0400;
const PROCESS_VM_READ = 0x0010;
const MEM_COMMIT = 0x1000;
const READABLE = new Set([0x02, 0x04, 0x08, 0x20, 0x40, 0x80]); // PAGE_READONLY/RW/WRITECOPY/EXEC_READ/EXEC_RW/EXEC_WRITECOPY
const MAX_REGION_BYTES = 128 * 1024 * 1024; // skip absurd mappings (GPU BARs etc.)
const CHUNK = 1024 * 1024;
const MAX_ADDR = 0x7fffffffffff;

const k32 = koffi.load("kernel32.dll");

// x64 layout, 48 bytes total: two pointers, AllocationProtect, PartitionId
// (WORD, Win8+) + 2 pad, then RegionSize as a SIZE_T (pointer-sized!), then
// State/Protect/Type DWORDs + trailing pad. VirtualQueryEx writes exactly 48
// bytes — a narrower dwLength fails it with ERROR_BAD_LENGTH and zero regions.
const MBI = koffi.struct("MEMORY_BASIC_INFORMATION", {
  BaseAddress: "void *",
  AllocationBase: "void *",
  AllocationProtect: "uint32",
  __align1: "uint32", // PartitionId (WORD) + alignment padding
  RegionSize: "uintptr", // SIZE_T — NOT a DWORD
  State: "uint32",
  Protect: "uint32",
  Type: "uint32",
  __align2: "uint32",
});

const PROCESSENTRY32W = koffi.struct("PROCESSENTRY32W", {
  dwSize: "uint32",
  cntUsage: "uint32",
  th32ProcessID: "uint32",
  th32DefaultHeapID: "uintptr",
  th32ModuleID: "uint32",
  cntThreads: "uint32",
  th32ParentProcessID: "uint32",
  pcPriClassBase: "int32",
  dwFlags: "uint32",
  szExeFile: koffi.array("uint16", 260),
});

const OpenProcess = k32.func("void * __stdcall OpenProcess(uint32, bool, uint32)");
const CloseHandle = k32.func("bool __stdcall CloseHandle(void *)");
const CreateToolhelp32Snapshot = k32.func(
  "void * __stdcall CreateToolhelp32Snapshot(uint32, uint32)",
);
const Process32FirstW = k32.func("bool __stdcall Process32FirstW(void *, PROCESSENTRY32W *)");
const Process32NextW = k32.func("bool __stdcall Process32NextW(void *, PROCESSENTRY32W *)");
const VirtualQueryEx = k32.func(
  "uintptr __stdcall VirtualQueryEx(void *, void *, MEMORY_BASIC_INFORMATION *, uintptr)",
);
const ReadProcessMemory = k32.func(
  "bool __stdcall ReadProcessMemory(void *, void *, void *, uintptr, uintptr *)",
);

function decodeWstr(arr: number[]): string {
  let s = "";
  for (const u of arr) {
    if (u === 0) break;
    s += String.fromCharCode(u);
  }
  return s;
}

export const winBackend: ScanBackend = {
  findProcess(names) {
    const snap = CreateToolhelp32Snapshot(2, 0); // TH32CS_SNAPPROCESS
    if (snap === null) return null;
    try {
      const entry = koffi.alloc(PROCESSENTRY32W, 1);
      koffi.encode(entry, PROCESSENTRY32W, {
        ...emptyEntry,
        dwSize: koffi.sizeof(PROCESSENTRY32W),
      });
      for (let ok = Process32FirstW(snap, entry); ok; ok = Process32NextW(snap, entry)) {
        const e = koffi.decode(entry, PROCESSENTRY32W) as {
          th32ProcessID: number;
          szExeFile: number[];
        };
        const name = decodeWstr(e.szExeFile);
        if (names.some((n) => n.toLowerCase() === name.toLowerCase()))
          return { pid: e.th32ProcessID, name };
      }
      return null;
    } finally {
      CloseHandle(snap);
    }
  },

  async *regions(pid) {
    const h = OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, false, pid);
    if (h === null) return;
    try {
      const mbiPtr = koffi.alloc(MBI, 1);
      const readPtr = koffi.alloc("uintptr", 1);
      const buf = Buffer.alloc(CHUNK);
      for (let addr = 0; addr <= MAX_ADDR;) {
        const got = VirtualQueryEx(h, koffi.as(BigInt(addr), "void *"), mbiPtr, koffi.sizeof(MBI));
        if (Number(got) < koffi.sizeof(MBI)) return;
        const mbi = koffi.decode(mbiPtr, MBI) as {
          BaseAddress: bigint;
          RegionSize: number;
          State: number;
          Protect: number;
        };
        const base = Number(mbi.BaseAddress);
        addr = base + Number(mbi.RegionSize);
        // The first region of every address space sits at 0 (null-page guard,
        // MEM_FREE) — only a zero-size region can loop forever; bail on it.
        if (addr <= base) return;
        if (mbi.State !== MEM_COMMIT || !READABLE.has(mbi.Protect & 0xff)) continue;
        const size = Math.min(Number(mbi.RegionSize), MAX_REGION_BYTES);
        for (let off = 0; off < size; off += CHUNK) {
          const len = Math.min(CHUNK, size - off);
          const ok = ReadProcessMemory(
            h,
            koffi.as(BigInt(base + off), "void *"),
            buf,
            len,
            readPtr,
          );
          if (!ok) break; // page became inaccessible: next region
          const n = Number(koffi.decode(readPtr, "uintptr"));
          if (n > 0) yield buf.subarray(0, n);
          if (n < len) break;
          // One event-loop turn between chunks: the walk is no longer one
          // giant blocking block on the main thread (2026-12-10 freeze fix).
          await yieldToEventLoop();
        }
      }
    } finally {
      CloseHandle(h);
    }
  },
};

const emptyEntry = {
  cntUsage: 0,
  th32ProcessID: 0,
  th32DefaultHeapID: 0,
  th32ModuleID: 0,
  cntThreads: 0,
  th32ParentProcessID: 0,
  pcPriClassBase: 0,
  dwFlags: 0,
  szExeFile: new Array<number>(260).fill(0),
};
