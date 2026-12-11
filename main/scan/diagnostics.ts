// Scan-failure triage (2026-12-11): when the authz scan comes up empty the
// game update almost certainly changed the memory layout, and guessing costs
// release cycles. This pass re-walks the regions once and reports WHAT is
// still there: hits for the profile pattern, for looser variants (case
// differences, UTF-16LE storage), plus whether the extractor could still
// build a complete authz from the hits and how many distinct candidates the
// dedup heuristic saw. A masked context snapshot of the first hit lands in
// the log next to the counts. Masking is the point: digits become 'd' and
// hex letters 'h', so structure ("?accountId=dddd…hhhh…&nonce=dddd…") stays
// visible while the account/nonce values themselves never reach the log file.

import { indexOfBytes, parsePattern, scanRegion } from "./extract";
import type { ScanProfile } from "./profile";

/** Occurrence cap per probe so a heap full of "nonce=" can't spin the count. */
const OCCURRENCE_CAP = 999;
const CONTEXT_BEFORE = 24;
const CONTEXT_AFTER = 96;

export interface ProbeReport {
  name: string;
  /** Total occurrences across all scanned chunks (capped, see `capped`). */
  count: number;
  capped: boolean;
}

export interface ScanDiagnostics {
  /** Region chunks examined. */
  regions: number;
  /** Bytes examined. */
  bytes: number;
  probes: ProbeReport[];
  /** Chunks where the profile pattern produced a complete authz string. */
  extractable: number;
  /** Distinct candidate authz strings (dedup analysis: < acceptCount fails). */
  distinct: number;
  /** Which probe the captured context came from + the masked snapshot. */
  contextProbe: string | null;
  context: string | null;
}

const ascii = (text: string): Uint8Array =>
  Uint8Array.from([...text].map((ch) => ch.charCodeAt(0)));

function utf16le(text: string): Uint8Array {
  const out = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) out[2 * i] = text.charCodeAt(i);
  return out;
}

const lowerByte = (b: number): number => (b >= 65 && b <= 90 ? b + 32 : b);

/** Case-insensitive indexOfBytes (ASCII letters only — needles are ASCII). */
export function indexOfBytesCI(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] === needle[j]) continue;
      if (lowerByte(haystack[i + j]!) !== lowerByte(needle[j]!)) continue outer;
    }
    return i;
  }
  return -1;
}

interface HitResult {
  at: number; // -1 when absent
  count: number; // occurrences of the needle in the haystack (capped)
}

function findHits(haystack: Uint8Array, needle: Uint8Array, ci: boolean): HitResult {
  const find = ci ? indexOfBytesCI : indexOfBytes;
  const at = find(haystack, needle);
  if (at < 0) return { at: -1, count: 0 };
  let count = 1;
  let from = at + needle.length;
  while (count < OCCURRENCE_CAP) {
    const next = find(haystack.subarray(from), needle);
    if (next < 0) break;
    count++;
    from += next + needle.length;
  }
  return { at, count };
}

function maskChar(ch: string): string {
  // Digits first: every decimal digit is also a hex digit, so a hex-first
  // check would swallow the nonce ("dddd…") into the account mask ("hhhh…").
  if (/[0-9]/.test(ch)) return "d";
  if (/[a-fA-F]/.test(ch)) return "h";
  return ch >= " " && ch <= "~" ? ch : ".";
}

/** True when the window looks like UTF-16LE ASCII text (odd bytes ~all NUL). */
function isMostlyWide(win: Uint8Array): boolean {
  let zeros = 0;
  let odds = 0;
  for (let i = 1; i < win.length; i += 2) {
    odds++;
    if (win[i] === 0) zeros++;
  }
  return odds > 0 && zeros / odds >= 0.5;
}

/**
 * A printable window around the hit with all hex chars -> 'h' and digits -> 'd'.
 * Wide (UTF-16LE) windows are decoded first so both encodings read the same.
 */
export function maskContext(chunk: Uint8Array, at: number): string {
  let start = Math.max(0, at - CONTEXT_BEFORE);
  const end = Math.min(chunk.length, at + CONTEXT_AFTER);
  const win = chunk.subarray(start, end);
  if (isMostlyWide(win)) {
    // keep the window on a character boundary: pair (at-2k, at-2k+1) reads
    if ((at - start) % 2 === 1) start -= 1;
    const decoded = new TextDecoder("utf-16le").decode(chunk.subarray(Math.max(0, start), end));
    return [...decoded].map(maskChar).join("");
  }
  let out = "";
  for (let i = start; i < end; i++) {
    const b = chunk[i]!;
    out += b >= 0x20 && b <= 0x7e ? maskChar(String.fromCharCode(b)) : ".";
  }
  return out;
}

interface Probe {
  name: string;
  bytes: Uint8Array;
  ci: boolean;
}

export function diagnoseScan(regions: Iterable<Uint8Array>, profile: ScanProfile): ScanDiagnostics {
  const probes: Probe[] = [
    {
      name: `pattern ${JSON.stringify(profile.pattern.trim())}`,
      bytes: parsePattern(profile.pattern),
      ci: false,
    },
    { name: "ci accountId", bytes: ascii("accountId"), ci: true },
    { name: "utf16 accountId", bytes: utf16le("accountId"), ci: false },
    { name: "ascii nonce=", bytes: ascii("nonce="), ci: false },
    { name: "utf16 nonce=", bytes: utf16le("nonce="), ci: false },
  ];
  const counts = probes.map(() => ({ count: 0, capped: false }));
  let regionCount = 0;
  let byteCount = 0;
  let extractable = 0;
  const candidates = new Set<string>();
  let contextProbe: string | null = null;
  let context: string | null = null;

  for (const chunk of regions) {
    regionCount++;
    byteCount += chunk.length;
    let chunkFirst: number = -1; // probe index of this chunk's first hit
    let chunkFirstAt = 0;
    for (let pi = 0; pi < probes.length; pi++) {
      const hit = findHits(chunk, probes[pi]!.bytes, probes[pi]!.ci);
      if (hit.at < 0) continue;
      const c = counts[pi]!;
      c.count += hit.count;
      if (c.count >= OCCURRENCE_CAP) c.capped = true;
      if (chunkFirst < 0) {
        chunkFirst = pi;
        chunkFirstAt = hit.at;
      }
    }
    // context from the highest-priority probe that hit anywhere, once only
    if (chunkFirst >= 0 && context === null) {
      contextProbe = probes[chunkFirst]!.name;
      context = maskContext(chunk, chunkFirstAt);
    }
    const extracted = scanRegion(chunk, profile);
    if (extracted !== null) {
      extractable++;
      candidates.add(extracted);
    }
  }

  return {
    regions: regionCount,
    bytes: byteCount,
    probes: probes.map((p, i) => ({ name: p.name, ...counts[i]! })),
    extractable,
    distinct: candidates.size,
    contextProbe,
    context,
  };
}

/** One multi-line log entry: the counts line, plus the context line when set. */
export function formatDiagnostics(r: ScanDiagnostics): string {
  const probes = r.probes.map((p) => `${p.name} ×${p.count}${p.capped ? "+" : ""}`).join(" · ");
  const head =
    `scan diagnostics: ${r.regions} regions · ${(r.bytes / (1024 * 1024)).toFixed(0)} MiB · ` +
    `${probes} | extractable ×${r.extractable} · distinct candidates ×${r.distinct}`;
  if (r.context === null || r.contextProbe === null) return head;
  return `${head}\ncontext around first '${r.contextProbe}' hit: ${r.context}`;
}
