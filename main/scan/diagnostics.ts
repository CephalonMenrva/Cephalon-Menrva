// TEMP-DEV-ONLY: remove this module once sync works again after the
// 2026-12-11 auth-string breakage. The permanent fix belongs in the
// hot-fix scan profile (resources/scan-profiles.json), not in app code.
//
// Scan-failure triage (2026-12-11): when the authz scan comes up empty the
// game update almost certainly changed the memory layout, and guessing costs
// release cycles. This pass re-walks the regions once and reports WHAT is
// still there: hit counts per probe (exact pattern, looser case/encoding/
// format variants), whether the extractor could still build a complete authz,
// how many distinct candidates the dedup heuristic saw, a case-variant
// histogram for the loose probes, and a masked context window around EVERY
// probe's first hit — the log alone must say how to fix the profile.
// Masking is the point: digits become 'd' and hex letters 'h', so structure
// ("?accountId=dddd…hhhh…&nonce=dddd…") stays visible while the account/nonce
// values themselves never reach the log file.

import { indexOfBytes, parsePattern, scanRegion } from "./extract";
import type { ScanProfile } from "./profile";

/** Occurrence cap per probe so a heap full of "nonce=" can't spin the count. */
const OCCURRENCE_CAP = 999;
const CONTEXT_BEFORE = 48;
const CONTEXT_AFTER = 96;
/** Distinct case variants tracked per loose probe; overflow folds into "(…)". */
const VARIANT_CAP = 32;

/** How a context window is read: ASCII probes byte-wise, wide probes decoded. */
export type MaskMode = "ascii" | "utf16";

export interface VariantCount {
  variant: string;
  count: number;
}

export interface ProbeReport {
  name: string;
  /** Total occurrences across all scanned chunks (capped, see `capped`). */
  count: number;
  capped: boolean;
  /** Case variants seen (loose ci probes only), most frequent first. */
  variants: VariantCount[];
  /** Masked window around this probe's FIRST hit, null when it never hit. */
  context: string | null;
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
}

const ascii = (text: string): Uint8Array =>
  Uint8Array.from([...text].map((ch) => ch.charCodeAt(0)));

function utf16le(text: string): Uint8Array {
  const out = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) out[2 * i] = text.charCodeAt(i);
  return out;
}

const latin1 = (bytes: Uint8Array): string => Buffer.from(bytes).toString("latin1");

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

/**
 * Find every occurrence of `needle` (capped). `collect`, when given, sees
 * each hit's absolute offset — the loose probes use it for the case-variant
 * histogram (masking would erase the case information otherwise).
 */
function findHits(
  haystack: Uint8Array,
  needle: Uint8Array,
  ci: boolean,
  collect?: (at: number) => void,
): HitResult {
  const find = ci ? indexOfBytesCI : indexOfBytes;
  const at = find(haystack, needle);
  if (at < 0) return { at: -1, count: 0 };
  let count = 1;
  collect?.(at);
  let from = at + needle.length;
  while (count < OCCURRENCE_CAP) {
    const next = find(haystack.subarray(from), needle);
    if (next < 0) break;
    const abs = from + next;
    collect?.(abs);
    count++;
    from = abs + needle.length;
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

/**
 * A printable window around the hit with digits -> 'd' and hex letters -> 'h'.
 * The mode comes from the probe that hit, never from a window heuristic: an
 * ASCII match inside a mostly-NUL window must stay readable (the first triage
 * round logged an all-dots context because a wide decode mangled the match).
 * Wide windows are decoded UTF-16LE so both encodings read the same.
 */
export function maskContext(chunk: Uint8Array, at: number, mode: MaskMode = "ascii"): string {
  let start = Math.max(0, at - CONTEXT_BEFORE);
  const end = Math.min(chunk.length, at + CONTEXT_AFTER);
  if (mode === "utf16") {
    // keep the window on a character boundary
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
  mode: MaskMode;
}

interface ProbeState {
  count: number;
  capped: boolean;
  context: string | null;
  variants: Map<string, number>;
  overflow: number; // distinct variants dropped once the map is full
}

/** Case variants by frequency; overflow folds into a trailing "(…)" entry. */
function sortVariants(st: ProbeState): VariantCount[] {
  const list = Array.from(st.variants, ([variant, count]) => ({ variant, count }));
  list.sort((a, b) => b.count - a.count);
  if (st.overflow > 0) list.push({ variant: "(…)", count: st.overflow });
  return list;
}

export function diagnoseScan(regions: Iterable<Uint8Array>, profile: ScanProfile): ScanDiagnostics {
  const probes: Probe[] = [
    {
      name: `pattern ${JSON.stringify(profile.pattern.trim())}`,
      bytes: parsePattern(profile.pattern),
      ci: false,
      mode: "ascii",
    },
    // Format variants of the account key: JSON-style (quoted key — the ci
    // flag because serializers capitalize keys) and bare `accountId=` (no
    // "?", the shape a rebuilt URL template would have).
    { name: `ci accountId":"`, bytes: ascii('accountId":"'), ci: true, mode: "ascii" },
    { name: "accountId=", bytes: ascii("accountId="), ci: false, mode: "ascii" },
    { name: "ci accountId", bytes: ascii("accountId"), ci: true, mode: "ascii" },
    { name: "utf16 accountId", bytes: utf16le("accountId"), ci: false, mode: "utf16" },
    { name: "ascii nonce=", bytes: ascii("nonce="), ci: false, mode: "ascii" },
    { name: "utf16 nonce=", bytes: utf16le("nonce="), ci: false, mode: "utf16" },
  ];
  const states: ProbeState[] = probes.map(() => ({
    count: 0,
    capped: false,
    context: null,
    variants: new Map<string, number>(),
    overflow: 0,
  }));
  let regionCount = 0;
  let byteCount = 0;
  let extractable = 0;
  const candidates = new Set<string>();

  for (const chunk of regions) {
    regionCount++;
    byteCount += chunk.length;
    for (let pi = 0; pi < probes.length; pi++) {
      const p = probes[pi]!;
      const st = states[pi]!;
      const hit = findHits(
        chunk,
        p.bytes,
        p.ci,
        p.ci
          ? (at) => {
              const v = latin1(chunk.subarray(at, at + p.bytes.length));
              if (st.variants.has(v)) st.variants.set(v, st.variants.get(v)! + 1);
              else if (st.variants.size < VARIANT_CAP) st.variants.set(v, 1);
              else st.overflow++;
            }
          : undefined,
      );
      if (hit.at < 0) continue;
      st.count += hit.count;
      if (st.count >= OCCURRENCE_CAP) st.capped = true;
      if (st.context === null) st.context = maskContext(chunk, hit.at, p.mode);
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
    probes: probes.map((p, i) => ({
      name: p.name,
      count: states[i]!.count,
      capped: states[i]!.capped,
      variants: sortVariants(states[i]!),
      context: states[i]!.context,
    })),
    extractable,
    distinct: candidates.size,
  };
}

/** Head line (counts) plus one masked context line per probe that hit. */
export function formatDiagnostics(r: ScanDiagnostics): string {
  const probes = r.probes
    .map((p) => {
      let s = `${p.name} ×${p.count}${p.capped ? "+" : ""}`;
      if (p.variants.length > 0)
        s += ` [${p.variants.map((v) => `${v.variant} ×${v.count}`).join(", ")}]`;
      return s;
    })
    .join(" · ");
  const head =
    `scan diagnostics: ${r.regions} regions · ${(r.bytes / (1024 * 1024)).toFixed(0)} MiB · ` +
    `${probes} | extractable ×${r.extractable} · distinct candidates ×${r.distinct}`;
  const contexts = r.probes
    .filter((p) => p.context !== null)
    .map((p) => `context[${p.name}]: ${p.context}`);
  return [head, ...contexts].join("\n");
}
