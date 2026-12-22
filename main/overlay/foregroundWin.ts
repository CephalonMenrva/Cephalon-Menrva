// Windows foreground-window probe (koffi FFI): the OS-level companion to
// EE.log's WM_ACTIVATEAPP lines, which the game flushes lazily (live
// forensics 2026-12-21: 37 s of backlog through one session). This is the
// syscall boundary: excluded from unit coverage (SPEC §8, same convention
// as scan/platform/win.ts); the call chain was verified against live
// windows on 2026-12-21 before shipping.
/* v8 ignore start */

import koffi from "koffi";
import type { ForegroundProbe } from "./focusPoller";

const user32 = koffi.load("user32.dll");
const k32 = koffi.load("kernel32.dll");

const GetForegroundWindow = user32.func("void * __stdcall GetForegroundWindow()");
const GetWindowThreadProcessId = user32.func(
  "uint32 __stdcall GetWindowThreadProcessId(void *, uint32 *)",
);
const OpenProcess = k32.func("void * __stdcall OpenProcess(uint32, bool, uint32)");
const CloseHandle = k32.func("bool __stdcall CloseHandle(void *)");
const QueryFullProcessImageNameW = k32.func(
  "bool __stdcall QueryFullProcessImageNameW(void *, uint32, uint16 *, uint32 *)",
);

/** QUERY_LIMITED_INFORMATION: enough for the image name, no VM access. */
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
/** UTF-16 code units for the image-path buffer (MAX_PATH is 260 chars). */
const NAME_BUF_UNITS = 512;

/**
 * true = the game process owns the foreground window, false = another
 * process does, null = no opinion (no foreground window, one of *our* own
 * windows is focused — an overlay click must not hide the overlay — or the
 * process could not be identified). null never counts as a change; the
 * caller keeps the current state instead of guessing. Resolving the exe
 * name from the pid every tick (instead of caching the game's pid) keeps
 * game restarts and crashes correct with no state to go stale.
 */
export function createWindowsForegroundProbe(
  processNames: string[],
  ownPid: number,
): ForegroundProbe {
  const wanted = new Set(processNames.map((n) => n.toLowerCase()));
  return () => {
    const hwnd = GetForegroundWindow();
    if (hwnd === null || hwnd === undefined) return null; // no foreground window
    const pidBuf = koffi.alloc("uint32", 1);
    GetWindowThreadProcessId(hwnd, pidBuf);
    const pid = koffi.decode(pidBuf, "uint32") as number;
    if (pid === ownPid) return null; // our own window has focus: stay quiet
    const h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
    if (h === null || h === undefined) return null; // unidentified: no opinion
    try {
      const nameBuf = koffi.alloc("uint16", NAME_BUF_UNITS + 8);
      const lenBuf = koffi.alloc("uint32", 1);
      koffi.encode(lenBuf, "uint32", NAME_BUF_UNITS);
      if (!QueryFullProcessImageNameW(h, 0, nameBuf, lenBuf)) return null;
      const len = koffi.decode(lenBuf, "uint32") as number;
      const words = koffi.decode(nameBuf, `uint16[${NAME_BUF_UNITS}]`) as ArrayLike<number>;
      let exe = "";
      for (let i = 0; i < len; i++) exe += String.fromCharCode(words[i]);
      const base = exe.slice(exe.lastIndexOf("\\") + 1).toLowerCase();
      return wanted.has(base);
    } finally {
      CloseHandle(h);
    }
  };
}
/* v8 ignore stop */
