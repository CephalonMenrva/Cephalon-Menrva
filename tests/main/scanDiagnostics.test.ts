// TEMP-DEV-ONLY: remove with main/scan/diagnostics.ts once sync works again.
//
// Triage-pass tests (2026-12-11 auth-string breakage): the whole point of
// main/scan/diagnostics.ts is that the next "no auth string found" lands in
// main.log with enough (masked) structure to fix the profile. These tests
// pin both halves: the probes see the layouts that matter, and the log text
// can never carry the raw account/nonce.

import { describe, expect, it } from "vitest";
import { BUILTIN_PROFILE } from "../../main/scan/profile";
import { pickAuthz } from "../../main/scan/extract";
import {
  diagnoseScan,
  formatDiagnostics,
  indexOfBytesCI,
  maskContext,
  maskWindow,
  type ScanDiagnostics,
} from "../../main/scan/diagnostics";

// Run masking: the 24-char account is one all-hex run -> h×24, the 10-digit
// nonce likewise h×10. Short words and punctuation survive untouched.
const ACCOUNT = "0123456789abcdef01234567";
const NONCE = "9876543210";
const MASKED_ACCOUNT = "h".repeat(24);
const MASKED_NONCE = "h".repeat(10);
const PATTERN_NAME = `pattern ${JSON.stringify(BUILTIN_PROFILE.pattern.trim())}`;

/** Senpai-style region: pad + "?accountId=<hex>&nonce=<digits>" + junk. */
function senpaiRegion(accountId = ACCOUNT, nonce = NONCE, pad = 32): Uint8Array {
  return Buffer.from(
    "x".repeat(pad) + `?accountId=${accountId}&nonce=${nonce}\u0000trailing`,
    "latin1",
  );
}

/** Probe counts by name — the log line is what users read, keep it stable. */
function countsByProbe(r: ScanDiagnostics): Record<string, number> {
  return Object.fromEntries(r.probes.map((p) => [p.name, p.count]));
}

describe("indexOfBytesCI", () => {
  it("matches regardless of ASCII case", () => {
    const hay = Buffer.from("prefix ?AccountID=abc", "latin1");
    expect(indexOfBytesCI(hay, Buffer.from("?accountId=", "latin1"))).toBe(7);
    expect(indexOfBytesCI(hay, Buffer.from("ACCOUNTID=", "latin1"))).toBe(8);
    expect(indexOfBytesCI(hay, Buffer.from("zz", "latin1"))).toBe(-1);
  });
});

describe("maskWindow", () => {
  it("masks hex runs 6+ and long alnum runs 16+, keeps short words", () => {
    expect(maskWindow("?accountId=0123456789abcdef01234567&nonce=9876543210")).toBe(
      `?accountId=${MASKED_ACCOUNT}&nonce=${MASKED_NONCE}`,
    );
    // JWT-shaped: one long non-hex segment per dot-separated piece
    const jwtSeg = "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9"; // 36 chars
    expect(maskWindow(`SessionToken ${jwtSeg}`)).toBe(`SessionToken ${"t".repeat(36)}`);
    // short hex words stay readable; 8+ all-hex runs mask
    expect(maskWindow("bed cafe deadbeef")).toBe("bed cafe hhhhhhhh");
  });
});

describe("maskContext", () => {
  it("keeps the structure readable while masking the values", () => {
    const r = senpaiRegion();
    const at = r.indexOf(Buffer.from("?accountId=", "latin1"));
    const ctx = maskContext(r, at);
    expect(ctx).toContain("?accountId="); // the field name survives (v2 masked it away)
    expect(ctx).toContain(MASKED_ACCOUNT); // the account slot, fully masked
    expect(ctx).toContain("&nonce=");
    expect(ctx).toContain(MASKED_NONCE); // the nonce, fully masked
    expect(ctx).not.toContain(ACCOUNT);
    expect(ctx).not.toContain(NONCE);
  });

  it("decodes a UTF-16LE window before masking when asked for utf16 mode", () => {
    const wide = Buffer.from(`?accountId=${ACCOUNT}&nonce=${NONCE}`, "utf16le");
    const ctx = maskContext(wide, 0, "utf16");
    expect(ctx).toContain("?accountId=");
    expect(ctx).toContain(MASKED_ACCOUNT);
    expect(ctx).toContain(MASKED_NONCE);
    expect(ctx).not.toContain(ACCOUNT);
    expect(ctx).not.toContain(NONCE);
  });

  it("clamps the window at the region edges", () => {
    const tiny = Buffer.from("?accountId=abc", "latin1");
    expect(() => maskContext(tiny, 0)).not.toThrow();
    expect(maskContext(tiny, 0).startsWith("?")).toBe(true);
  });
});

describe("diagnoseScan", () => {
  it("reports zeros and no context for an empty walk", async () => {
    const r = await diagnoseScan([], BUILTIN_PROFILE);
    expect(r.regions).toBe(0);
    expect(r.bytes).toBe(0);
    expect(r.extractable).toBe(0);
    expect(r.distinct).toBe(0);
    expect(r.probes.every((p) => p.context === null)).toBe(true);
    expect(Object.values(countsByProbe(r)).every((c) => c === 0)).toBe(true);
  });

  it("sees a senpai-style region as fully extractable", async () => {
    const r = await diagnoseScan([senpaiRegion(), senpaiRegion()], BUILTIN_PROFILE);
    expect(r.regions).toBe(2);
    expect(r.bytes).toBeGreaterThan(0);
    expect(r.extractable).toBe(2);
    expect(r.distinct).toBe(1); // same account+nonce in both regions
    const counts = countsByProbe(r);
    expect(counts[PATTERN_NAME]).toBe(2);
    expect(counts["ci accountId"]).toBe(2); // the strict hit is also a ci hit
    expect(counts["ci token"]).toBe(0);
    expect(counts["ci auth"]).toBe(0);
    expect(counts["ci session"]).toBe(0);
    expect(counts["eyJ"]).toBe(0);
    expect(counts["utf16 accountId"]).toBe(0);
    // every probe that hit carries its own masked context window
    const pat = r.probes.find((x) => x.name === PATTERN_NAME)!;
    expect(pat.context).toContain(MASKED_ACCOUNT);
    const ci = r.probes.find((x) => x.name === "ci accountId")!;
    expect(ci.variants).toEqual([{ variant: "accountId", count: 2 }]);
  });

  it("flags a case-changed layout: ci probe sees it, extractor cannot use it", async () => {
    // The 2026-12-11 failure mode: the strict "?accountId=" pattern misses
    // "?AccountID=" — pickAuthz returns null while the string is still there.
    const region = Buffer.from(`?AccountID=${ACCOUNT}&nonce=${NONCE}`, "latin1");
    const r = await diagnoseScan([region], BUILTIN_PROFILE);
    expect(await pickAuthz([region], BUILTIN_PROFILE)).toBeNull(); // the scan really failed
    expect(r.extractable).toBe(0);
    expect(r.distinct).toBe(0);
    const counts = countsByProbe(r);
    expect(counts[PATTERN_NAME]).toBe(0);
    expect(counts["ci accountId"]).toBe(1);
    const ci = r.probes.find((x) => x.name === "ci accountId")!;
    expect(ci.variants).toEqual([{ variant: "AccountID", count: 1 }]); // casing disambiguated
    // v3 keeps the field name readable, so the context shows the exact shape
    expect(ci.context).toContain("?AccountID=");
    expect(ci.context).toContain(MASKED_ACCOUNT);
  });

  it("spots a JSON-token layout via the loose auth probes", async () => {
    // The 2026-12-11 report left only PascalCase AccountId in binary records;
    // a token-shaped credential is the next hypothesis to price out.
    const jwt = "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig";
    const region = Buffer.from(`{"SessionToken":"${jwt}"}`, "latin1");
    const r = await diagnoseScan([region], BUILTIN_PROFILE);
    expect(r.extractable).toBe(0);
    const counts = countsByProbe(r);
    expect(counts[PATTERN_NAME]).toBe(0);
    expect(counts["ci token"]).toBe(1);
    expect(counts["ci session"]).toBe(1);
    expect(counts["eyJ"]).toBe(2); // both JWT segments start with eyJ
    expect(counts["ci auth"]).toBe(0);
    expect(counts["ci accountId"]).toBe(0);
    const p = r.probes.find((x) => x.name === "eyJ")!;
    expect(p.context).toContain("SessionToken"); // field name readable…
    expect(p.context).not.toContain(jwt); // …while the token itself is masked
  });

  it("finds a UTF-16LE stored authz via the wide probe only", async () => {
    const wide = Buffer.from(`?accountId=${ACCOUNT}&nonce=${NONCE}`, "utf16le");
    const r = await diagnoseScan([wide], BUILTIN_PROFILE);
    expect(r.extractable).toBe(0);
    const counts = countsByProbe(r);
    expect(counts[PATTERN_NAME]).toBe(0);
    expect(counts["ci accountId"]).toBe(0);
    expect(counts["utf16 accountId"]).toBe(1);
    // the wide probe's context is decoded before masking, not byte-wise
    const wp = r.probes.find((x) => x.name === "utf16 accountId")!;
    expect(wp.context).toContain("?accountId=");
    expect(wp.context).toContain(MASKED_ACCOUNT);
  });

  it("explains a dedup failure: candidates present but none repeats", async () => {
    // pickAuthz needs acceptCount (3) repeats of one candidate; two one-off
    // matches leave the scan empty even though the layout still parses.
    const a = senpaiRegion(ACCOUNT, "1111111111");
    const b = senpaiRegion("fedcba9876543210fedcba98", "2222222222");
    expect(await pickAuthz([a, b], BUILTIN_PROFILE)).toBeNull();
    const r = await diagnoseScan([a, b], BUILTIN_PROFILE);
    expect(r.extractable).toBe(2);
    expect(r.distinct).toBe(2);
  });

  it("caps occurrence counts so a hit-heavy heap cannot spin", async () => {
    const chunk = Buffer.concat(
      Array.from({ length: 1000 }, () => Buffer.from("accountId=", "latin1")),
    );
    const r = await diagnoseScan([chunk], BUILTIN_PROFILE);
    const p = r.probes.find((x) => x.name === "ci accountId")!;
    expect(p.count).toBe(999);
    expect(p.capped).toBe(true);
  });

  it("histograms the case variants a loose probe saw", async () => {
    // The 2026-12-11 log had 88 ci hits and no way to tell which casing —
    // masking erases case, so the probe records it before masking.
    const region = Buffer.from("accountId and AccountId and ACCOUNTID", "latin1");
    const r = await diagnoseScan([region], BUILTIN_PROFILE);
    const ci = r.probes.find((x) => x.name === "ci accountId")!;
    expect(ci.count).toBe(3);
    expect(ci.variants).toEqual([
      { variant: "accountId", count: 1 },
      { variant: "AccountId", count: 1 },
      { variant: "ACCOUNTID", count: 1 },
    ]);
  });
});

describe("formatDiagnostics", () => {
  it("summarizes regions, probes, extractability and dedup in one head line", async () => {
    const text = formatDiagnostics(await diagnoseScan([senpaiRegion()], BUILTIN_PROFILE));
    expect(text.startsWith("scan diagnostics: 1 regions · ")).toBe(true);
    expect(text).toContain(`ci accountId ×1`);
    expect(text).toContain("extractable ×1");
    expect(text).toContain("distinct candidates ×1");
    expect(text).toContain(`\ncontext[${PATTERN_NAME}]:`);
    expect(text).toContain(MASKED_ACCOUNT); // the context rides along in the log
  });

  it("omits the context line when nothing hit", async () => {
    const text = formatDiagnostics(await diagnoseScan([], BUILTIN_PROFILE));
    expect(text).not.toContain("\n");
    expect(text).toContain("extractable ×0");
    expect(text).toContain("distinct candidates ×0");
  });

  it("never leaks the raw account or nonce into the log text", async () => {
    const text = formatDiagnostics(await diagnoseScan([senpaiRegion()], BUILTIN_PROFILE));
    expect(text).not.toContain(ACCOUNT);
    expect(text).not.toContain(NONCE);
  });
});
