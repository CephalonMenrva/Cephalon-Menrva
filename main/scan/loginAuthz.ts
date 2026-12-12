// Login-response auth fallback (ported from WFHelper's services/gameMemoryAuthz.ts,
// commit d57238f). Since game build 2026.12.08 the `?accountId=` query string often
// only exists in the buffer of a request in flight — usually gone by the time a scan
// runs. login.php's response stays in memory for the whole session and holds
// everything needed to rebuild the auth string:
//
//   {..."Nonce":<digits>,"BuildLabel":"...",..."id":"<accountId>"...}
//
// The Nonce in that response is the one the game sends. The markers below are the
// structural JSON shape of that response — deliberately NOT a tuning knob, so they
// do not live in resources/scan-profiles.json (only the hot-fix pattern does).
//
// Adaptation to our chunk/region API (WFHelper's visitor gets absolute addresses
// and a reader that can re-read; ScanBackend.regions() yields plain
// AsyncIterable<Uint8Array> chunks, ascending, each byte exactly once):
//   - "Addresses" are virtual stream offsets: the walk yields every readable byte
//     once in ascending order, so cumulative offsets uniquely identify positions —
//     all the collector needs them for (dedupe + window math).
//   - WFHelper re-reads an 8 KiB span around each anchor in finish(reader) because
//     the "id" can sit in a different chunk than the "Nonce". We cannot re-read, so
//     a bounded carry-over buffer (LOGIN_ID_WINDOW + slack) keeps the lookbehind
//     whole, and an anchor whose window runs past the current chunk stashes its
//     bytes (<16 KiB) and is parsed when a later chunk completes the window.
//   - The query-string path keeps pickAuthz's exact semantics (first pattern hit
//     per chunk, first candidate seen acceptCount times wins, walk may stop early).

import { indexOfBytes, scanRegion } from "./extract";
import type { ScanProfile } from "./profile";

const LOGIN_NONCE_MARKER = Buffer.from('"Nonce":');
// The tail check rejects other JSON that uses "Nonce" (e.g. Discord RPC's "nonce":null).
const LOGIN_NONCE_TAIL = Buffer.from(',"BuildLabel":"');
const LOGIN_ID_KEY = Buffer.from('"id":"');
// The account id sat ~752 bytes after the Nonce in the 2026.12.08 build; 8 KiB
// covers that in either direction.
const LOGIN_ID_WINDOW = 8 * 1024;
// "Nonce": is a common JSON key; cap how many anchors we go back and read per process.
const MAX_LOGIN_ANCHORS = 64;
const MAX_NONCE_DIGITS = 24; // DE nonces are ms timestamps; more digits = another key
const ACCOUNT_ID_LEN = 24; // DE account ids are 24-hex Mongo ObjectIds
const QUOTE = 0x22;
const HEX24 = /^[0-9a-f]{24}$/i;
// Carry-over: enough of the previous chunk to cover the 8 KiB lookbehind of an
// anchor at a chunk start, plus the longest marker that can straddle a boundary.
const CARRY_BYTES = LOGIN_ID_WINDOW + 64;

function startsWith(view: Uint8Array, at: number, marker: Uint8Array): boolean {
  if (at + marker.length > view.length) return false;
  for (let i = 0; i < marker.length; i++) {
    if (view[at + i] !== marker[i]) return false;
  }
  return true;
}

function isDigitByte(c: number): boolean {
  return c >= 0x30 && c <= 0x39;
}

function latin1(view: Uint8Array, start: number, end: number): string {
  return Buffer.from(view.subarray(start, end)).toString("latin1");
}

/** A NUL between two offsets means "different memory text" — WFHelper's barrier. */
function hasNul(view: Uint8Array, from: number, to: number): boolean {
  return view.subarray(from, to).includes(0);
}

/** Concatenate into a fresh copy: chunks are views on the backend's reused read
 *  buffer, so anything kept past the current feed() must be copied. */
function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/** First index of `needle` in view[from, until), or -1. */
function nextIndexOf(view: Uint8Array, needle: Uint8Array, from: number, until: number): number {
  const idx = indexOfBytes(view.subarray(from, until), needle);
  return idx === -1 ? -1 : from + idx;
}

/** Last index of `needle` starting at or before `from` and at or after `floor`, or -1. */
function prevIndexOf(view: Uint8Array, needle: Uint8Array, from: number, floor: number): number {
  for (let i = Math.min(from, view.length - needle.length); i >= floor; i--) {
    if (startsWith(view, i, needle)) return i;
  }
  return -1;
}

export type LoginRejection = "notLoginResponse" | "truncated" | "missingLoginId";

export interface LoginParseResult {
  authz: string | null;
  rejection: LoginRejection | null;
}

/** Digits right after the marker (at most MAX_NONCE_DIGITS of them). `ok` is
 *  false for an empty run or one that keeps going past the cap; the login path
 *  collapses every nonce-shape failure into "notLoginResponse" exactly like the
 *  reference — a malformed nonce means the key is not login.php's response. */
function readNonceDigits(
  view: Uint8Array,
  start: number,
): { digits: string; end: number; ok: boolean } {
  let p = start;
  while (p < view.length && p - start < MAX_NONCE_DIGITS && isDigitByte(view[p])) p++;
  const digits = latin1(view, start, p);
  const ok = digits.length > 0 && (p === view.length || !isDigitByte(view[p]));
  return { digits, end: p, ok };
}

/** The 24-hex value of `"id":"<id>"` at `at` (lowercased), or null. */
function loginIdAt(view: Uint8Array, at: number): string | null {
  const idStart = at + LOGIN_ID_KEY.length;
  if (idStart + ACCOUNT_ID_LEN + 1 > view.length) return null;
  if (view[idStart + ACCOUNT_ID_LEN] !== QUOTE) return null; // closing quote
  const id = latin1(view, idStart, idStart + ACCOUNT_ID_LEN);
  return HEX24.test(id) ? id.toLowerCase() : null;
}

/** The account id of the login response around a Nonce key at `from` whose
 *  digits end at `to`: the nearest `"id":"<24 hex>"` after it, else before it,
 *  with no NUL in between so it is the same JSON text. Both directions are
 *  capped at LOGIN_ID_WINDOW from the anchor — the reference clamps the re-read
 *  span the same way. */
function findLoginAccountId(view: Uint8Array, from: number, to: number): string | null {
  const aheadLimit = Math.min(view.length, from + LOGIN_ID_WINDOW);
  for (
    let i = nextIndexOf(view, LOGIN_ID_KEY, to, aheadLimit);
    i !== -1;
    i = nextIndexOf(view, LOGIN_ID_KEY, i + 1, aheadLimit)
  ) {
    if (hasNul(view, to, i)) break;
    const id = loginIdAt(view, i);
    if (id) return id;
  }
  const floor = Math.max(0, from - LOGIN_ID_WINDOW);
  for (let i = prevIndexOf(view, LOGIN_ID_KEY, from - 1, floor); i >= floor;) {
    if (hasNul(view, i, from)) break;
    const id = loginIdAt(view, i);
    if (id) return id;
    i = prevIndexOf(view, LOGIN_ID_KEY, i - 1, floor);
  }
  return null;
}

/** Parse login.php's response at a `"Nonce":` key into the auth query string.
 *  The tagged rejection keeps the failure categories observable for tests
 *  without the diagnostics scaffolding e187ecc removed. */
export function parseLoginResponseAt(view: Uint8Array, at: number): LoginParseResult {
  if (!startsWith(view, at, LOGIN_NONCE_MARKER))
    return { authz: null, rejection: "notLoginResponse" };
  const nonce = readNonceDigits(view, at + LOGIN_NONCE_MARKER.length);
  if (!nonce.ok) return { authz: null, rejection: "notLoginResponse" };
  const tail = view.subarray(nonce.end, nonce.end + LOGIN_NONCE_TAIL.length);
  if (tail.length < LOGIN_NONCE_TAIL.length) return { authz: null, rejection: "truncated" };
  if (!startsWith(view, nonce.end, LOGIN_NONCE_TAIL))
    return { authz: null, rejection: "notLoginResponse" };
  const accountId = findLoginAccountId(view, at, nonce.end);
  if (accountId === null) return { authz: null, rejection: "missingLoginId" };
  return { authz: `?accountId=${accountId}&nonce=${nonce.digits}`, rejection: null };
}

/** Pick a unique most-frequent match; equal leaders are not safe to use. */
export function bestAuthz(counts: Map<string, number>): {
  authz: string | null;
  hits: number;
  ambiguous: boolean;
} {
  let authz: string | null = null;
  let hits = 0;
  let ambiguous = false;
  for (const [k, v] of counts) {
    if (v > hits) {
      authz = k;
      hits = v;
      ambiguous = false;
    } else if (v === hits && v > 0) {
      ambiguous = true;
    }
  }
  return { authz: ambiguous ? null : authz, hits, ambiguous };
}

export interface AuthzCollector {
  /** Feed one chunk of the walk. Chunks must be yielded once each, ascending
   *  (ScanBackend.regions() guarantees this); the chunk is only borrowed for
   *  the call — anything kept past it is copied. */
  feed(chunk: Uint8Array): void;
  /** True once the query-string path has an acceptCount winner: the walk may
   *  stop early, exactly where pickAuthz would have returned. */
  readonly primaryDone: boolean;
  /** Finish the walk and pick: the primary acceptCount winner if there is one,
   *  else the unique most-frequent login-reconstructed string, else null. */
  resolve(): { authz: string | null; source: "query" | "login" };
}

interface PendingAnchor {
  /** Virtual address of the "Nonce": key. */
  at: number;
  /** Virtual address of stash[0]: anchor - LOGIN_ID_WINDOW, clamped to the stream. */
  base: number;
  /** Copied stream bytes starting at `base`; grows as chunks complete the window. */
  stash: Uint8Array;
}

/** Counts auth candidates from both signals in one walk: the request query
 *  string (pickAuthz's dedup heuristic, may end the walk early) and login.php's
 *  response — the fallback for builds where the query string is already gone
 *  from memory (2026.12.08+). */
export function createAuthzCollector(profile: ScanProfile): AuthzCollector {
  const primaryCounts = new Map<string, number>();
  const loginCounts = new Map<string, number>();
  const seenAnchors = new Set<number>(); // virtual addresses already counted
  const pending: PendingAnchor[] = [];
  let primaryAuthz: string | null = null;
  let anchorCount = 0;
  let carry = new Uint8Array(0); // tail of the stream before the next chunk
  let streamPos = 0; // virtual address of the next chunk's first byte

  const bumpLogin = (authz: string): void => {
    loginCounts.set(authz, (loginCounts.get(authz) ?? 0) + 1);
  };

  return {
    get primaryDone() {
      return primaryAuthz !== null;
    },

    feed(chunk) {
      // Primary path: pickAuthz's exact per-chunk semantics — first pattern hit
      // per chunk, first candidate seen acceptCount times wins, walk may stop.
      const candidate = scanRegion(chunk, profile);
      if (candidate !== null) {
        const count = (primaryCounts.get(candidate) ?? 0) + 1;
        if (count >= profile.acceptCount) primaryAuthz = candidate;
        else primaryCounts.set(candidate, count);
      }

      // Combined carry+chunk view: a marker straddling the boundary is whole here.
      const view = carry.length > 0 ? concatBytes(carry, chunk) : chunk;
      const viewBase = streamPos - carry.length;
      const streamEnd = streamPos + chunk.length;

      // Grow deferred anchors: append chunk bytes until each ±8 KiB window is
      // whole, then parse it. Each stash only ever takes bytes up to the stream
      // end it was grown to, so there are never gaps between stashed bytes.
      for (let i = pending.length - 1; i >= 0; i--) {
        const p = pending[i]!;
        const need = p.at + LOGIN_ID_WINDOW;
        const take = Math.min(need, streamEnd);
        p.stash = concatBytes(p.stash, chunk.subarray(0, take - streamPos));
        if (take >= need) {
          pending.splice(i, 1);
          const parsed = parseLoginResponseAt(p.stash, p.at - p.base);
          if (parsed.authz !== null) bumpLogin(parsed.authz);
        }
      }

      // Discover "Nonce": anchors in the combined view. Dedupe by virtual
      // address: the carry re-shows the tail of the previous view, and a marker
      // straddling the boundary is only whole here.
      let idx = nextIndexOf(view, LOGIN_NONCE_MARKER, 0, view.length);
      while (idx !== -1) {
        const at = viewBase + idx;
        idx = nextIndexOf(view, LOGIN_NONCE_MARKER, idx + 1, view.length);
        if (seenAnchors.has(at)) continue;
        seenAnchors.add(at);
        anchorCount += 1;
        if (anchorCount > MAX_LOGIN_ANCHORS) continue; // "Nonce": is common JSON
        if (at + LOGIN_ID_WINDOW > streamEnd) {
          // The forward window runs past the stream: stash what we have and
          // finish it when later chunks arrive (resolve() clamps the rest).
          const low = Math.max(viewBase, at - LOGIN_ID_WINDOW);
          pending.push({ at, base: low, stash: view.slice(low - viewBase) });
          continue;
        }
        const parsed = parseLoginResponseAt(view, at - viewBase);
        if (parsed.authz !== null) bumpLogin(parsed.authz);
      }

      carry = view.slice(Math.max(0, view.length - CARRY_BYTES));
      streamPos = streamEnd;
    },

    resolve() {
      // Finish deferred anchors against the bytes actually read: WFHelper's
      // finish() re-reads the readable span; a walk that ended early leaves the
      // window clamped and the parser rejects whatever is too short.
      for (const p of pending) {
        const parsed = parseLoginResponseAt(p.stash, p.at - p.base);
        if (parsed.authz !== null) bumpLogin(parsed.authz);
      }
      pending.length = 0;
      if (primaryAuthz !== null) return { authz: primaryAuthz, source: "query" };
      return { authz: bestAuthz(loginCounts).authz, source: "login" };
    },
  };
}
