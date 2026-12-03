// Scan profile (SPEC §4): the byte pattern + offsets live in a data file
// (resources/scan-profiles.json) so a game update can be hot-fixed without a
// rebuild. The builtin below is the fallback that ships in the binary and
// matches senpai's main.cpp exactly.

export interface ScanProfile {
  /** Space-separated hex bytes, e.g. "3F 61 ...". */
  pattern: string;
  /** Offset from pattern match to the start of the accountId (senpai: +11). */
  accountOffset: number;
  /** accountId length in bytes (senpai reads 24). */
  accountLength: number;
  /** Bytes to skip after the accountId before the nonce digits ("&nonce="). */
  nonceSkip: number;
  /** Dedup heuristic: accept the first authz seen this many times. */
  acceptCount: number;
  /** Candidate process names per platform (Linux truncates to 15 chars). */
  processes: { win: string[]; linux: string[] };
}

export const BUILTIN_PROFILE: ScanProfile = {
  pattern: "3F 61 63 63 6F 75 6E 74 49 64 3D", // "?accountId="
  accountOffset: 11,
  accountLength: 24,
  nonceSkip: 7, // "&nonce="
  acceptCount: 3,
  processes: {
    win: ["Warframe.x64.exe"],
    linux: ["Warframe.x64", "Warframe.x64.ex"],
  },
};

export class ScanProfileError extends Error {}

function strArray(v: unknown, fallback: string[], name: string): string[] {
  if (v === undefined) return fallback;
  if (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string" && x.length > 0))
    return v as string[];
  throw new ScanProfileError(`processes.${name} must be a non-empty string array`);
}

function posInt(v: unknown, fallback: number, name: string): number {
  if (v === undefined) return fallback;
  if (typeof v !== "number" || !Number.isInteger(v) || v <= 0)
    throw new ScanProfileError(`${name} must be a positive integer`);
  return v;
}

/**
 * Parse + validate a hot-fix profile. Missing fields fall back to the builtin;
 * malformed fields throw so a typo in the data file fails loudly.
 */
export function parseScanProfile(jsonText: string): ScanProfile {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new ScanProfileError("scan profile is not valid JSON");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new ScanProfileError("scan profile is not an object");
  const o = raw as Partial<ScanProfile>;
  if (o.pattern !== undefined && typeof o.pattern !== "string")
    throw new ScanProfileError("pattern must be a string");
  const profile: ScanProfile = {
    pattern: o.pattern ?? BUILTIN_PROFILE.pattern,
    accountOffset: posInt(o.accountOffset, BUILTIN_PROFILE.accountOffset, "accountOffset"),
    accountLength: posInt(o.accountLength, BUILTIN_PROFILE.accountLength, "accountLength"),
    nonceSkip: posInt(o.nonceSkip, BUILTIN_PROFILE.nonceSkip, "nonceSkip"),
    acceptCount: posInt(o.acceptCount, BUILTIN_PROFILE.acceptCount, "acceptCount"),
    processes: {
      win: strArray(o.processes?.win, BUILTIN_PROFILE.processes.win, "win"),
      linux: strArray(o.processes?.linux, BUILTIN_PROFILE.processes.linux, "linux"),
    },
  };
  // Fail loudly on a bad pattern string instead of at scan time.
  try {
    for (const byte of profile.pattern.trim().split(/\s+/)) assertHexByte(byte);
  } catch (e) {
    throw new ScanProfileError(`pattern invalid: ${(e as Error).message}`);
  }
  return profile;
}

/** Which process names apply on a given platform (keeps callers branch-free). */
export function processNamesFor(platform: string, p: ScanProfile): string[] {
  return platform === "win32" ? p.processes.win : p.processes.linux;
}

export function assertHexByte(token: string): number {
  if (!/^[0-9a-fA-F]{2}$/.test(token)) throw new ScanProfileError(`bad hex byte: ${token}`);
  return parseInt(token, 16);
}
