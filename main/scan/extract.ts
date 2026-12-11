// Pure authz extraction from raw memory bytes (ported from senpai's
// gruzzleAuthz, main.cpp lines 17-58). The platform reader feeds us one
// memory region at a time; this module does the byte-level work and can be
// fully unit-tested without a game process.

import { assertHexByte, type ScanProfile } from "./profile";

export function parsePattern(hex: string): Uint8Array {
  const tokens = hex.trim().split(/\s+/);
  if (tokens[0] === "") throw new Error("scan pattern is empty");
  return Uint8Array.from(tokens.map(assertHexByte));
}

/** Index of the first occurrence of `needle` in `haystack`, or -1. */
export function indexOfBytes(haystack: Uint8Array, needle: Uint8Array): number {
  if (needle.length === 0) return 0;
  if (needle.length > haystack.length) return -1;
  // Native first-byte scan (memchr speed) + byte-wise verification of the
  // tail. The old all-JS nested loop compared every position of the walk;
  // the pattern's first byte ("?" for "?accountId=") is rare in binary
  // memory, so this turns the dominant cost of a multi-GiB pass into a
  // handful of native scans (2026-12-10: minutes -> seconds).
  const first = needle[0]!;
  for (
    let i = haystack.indexOf(first);
    i >= 0 && i + needle.length <= haystack.length;
    i = haystack.indexOf(first, i + 1)
  ) {
    let match = true;
    for (let j = 1; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        match = false;
        break;
      }
    }
    if (match) return i;
  }
  return -1;
}

const ASCII_DIGIT = /^[0-9]$/;

function latin1(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("latin1");
}

/**
 * Scan one memory region for the first `<pattern><accountId>&nonce=<digits>`
 * occurrence and rebuild the authz query string. Returns null when the region
 * has no match or the match is malformed (senpai simply skips those).
 */
export function scanRegion(region: Uint8Array, profile: ScanProfile): string | null {
  const pattern = parsePattern(profile.pattern);
  const at = indexOfBytes(region, pattern);
  if (at < 0) return null;

  const acctStart = at + profile.accountOffset;
  const acctBytes = region.subarray(acctStart, acctStart + profile.accountLength);
  // senpai takes the raw 24 bytes; we keep only the hex run (account ids are
  // 24 hex chars) so trailing garbage can never reach the URL.
  const acct = latin1(acctBytes);
  const hexLen = /^[0-9a-fA-F]*/.exec(acct)![0].length; // always non-null: * pattern
  if (hexLen === 0) return null;

  // digits run after `&nonce=`; senpai reads until a non-digit.
  const digitsStart = acctStart + profile.accountLength + profile.nonceSkip;
  let digits = "";
  for (let i = digitsStart; i < region.length; i++) {
    const c = latin1(region.subarray(i, i + 1));
    if (!ASCII_DIGIT.test(c)) break;
    digits += c;
  }

  const accountId = acct.slice(0, hexLen);
  return `?accountId=${accountId}&nonce=${digits}`;
}

/**
 * Feed regions through scanRegion and apply senpai's dedup heuristic
 * (main.cpp lines 42-53): the first authz string seen `acceptCount` times
 * wins; it filters stale/garbage matches from a live process.
 *
 * Accepts sync arrays (tests) and async region streams (production: the
 * backend yields chunk by chunk, awaiting the event loop in between, so the
 * main process stays responsive during a multi-GiB walk — 2026-12-10).
 */
export async function pickAuthz(
  regions: Iterable<Uint8Array> | AsyncIterable<Uint8Array>,
  profile: ScanProfile,
): Promise<string | null> {
  const seen = new Map<string, number>();
  for await (const region of regions) {
    const candidate = scanRegion(region, profile);
    if (candidate === null) continue;
    const count = (seen.get(candidate) ?? 0) + 1;
    if (count >= profile.acceptCount) return candidate;
    seen.set(candidate, count);
  }
  return null;
}
