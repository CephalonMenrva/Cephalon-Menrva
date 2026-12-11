// Platform-agnostic entry point (SPEC §4): findAuthzString() picks the right
// backend and runs the pure, fully-tested scan core over its regions.
/* v8 ignore start */ // backend selection + FFI: covered by README manual smoke

import type { ScanProfile } from "./profile";
import { pickAuthz } from "./extract";
import type { ScanBackend } from "./platform/types";

export interface AuthzHit {
  pid: number;
  authz: string; // "?accountId=...&nonce=..."
}

export function loadBackend(): ScanBackend | null {
  // Lazy require on purpose: the platform modules call koffi.load() at import
  // time, and loading the wrong native library would crash the main process.
  switch (process.platform) {
    case "win32":
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require("./platform/win").winBackend;
    case "linux":
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require("./platform/linux").linuxBackend;
    default:
      return null;
  }
}

/** One full pass: find the game process, scan its memory, apply dedup-at-N. */
export async function findAuthzString(
  profile: ScanProfile,
  backend = loadBackend(),
): Promise<AuthzHit | null> {
  if (!backend) return null;
  const names = process.platform === "win32" ? profile.processes.win : profile.processes.linux;
  const proc = backend.findProcess(names);
  if (!proc) return null;
  const authz = await pickAuthz(backend.regions(proc.pid), profile);
  return authz === null ? null : { pid: proc.pid, authz };
}
