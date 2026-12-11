import { describe, expect, it } from "vitest";
import {
  BUILTIN_PROFILE,
  ScanProfileError,
  parseScanProfile,
  processNamesFor,
} from "../../main/scan/profile";
import { indexOfBytes, parsePattern, pickAuthz, scanRegion } from "../../main/scan/extract";

const patternBytes = parsePattern(BUILTIN_PROFILE.pattern); // "?accountId="

/** Build a fake memory region containing one authz occurrence (senpai layout). */
function regionWith(accountId: string, nonce: string, pad = 37): Uint8Array {
  const s =
    "x".repeat(pad) + "?accountId=" + accountId + "&nonce=" + nonce + "\u0000trailing garbage";
  return Buffer.from(s, "latin1");
}

describe("parseScanProfile", () => {
  it("accepts a partial hot-fix file with builtin fallbacks", () => {
    const p = parseScanProfile('{"pattern": "41 42"}');
    expect(p.pattern).toBe("41 42");
    expect(p.accountOffset).toBe(BUILTIN_PROFILE.accountOffset);
    expect(p.processes.win).toEqual(["Warframe.x64.exe"]);
  });

  it("accepts a full override", () => {
    const p = parseScanProfile(
      JSON.stringify({
        ...BUILTIN_PROFILE,
        acceptCount: 2,
        processes: { win: ["Game.exe"], linux: ["Game"] },
      }),
    );
    expect(p.acceptCount).toBe(2);
    expect(p.processes.linux).toEqual(["Game"]);
  });

  it("processNamesFor picks the platform list", () => {
    expect(processNamesFor("win32", BUILTIN_PROFILE)).toEqual(["Warframe.x64.exe"]);
    expect(processNamesFor("linux", BUILTIN_PROFILE)).toContain("Warframe.x64");
    expect(processNamesFor("darwin", BUILTIN_PROFILE)).toEqual(BUILTIN_PROFILE.processes.linux);
  });

  it("throws on bad JSON / non-objects / bad fields", () => {
    expect(() => parseScanProfile("{oops")).toThrow(ScanProfileError);
    expect(() => parseScanProfile("[]")).toThrow(/not an object/);
    expect(() => parseScanProfile('{"accountOffset": 0}')).toThrow(/positive integer/);
    expect(() => parseScanProfile('{"accountOffset": 1.5}')).toThrow(/positive integer/);
    expect(() => parseScanProfile('{"pattern": 5}')).toThrow(/pattern must be a string/);
    expect(() => parseScanProfile('{"pattern": "3F ZZ"}')).toThrow(/pattern invalid/);
    expect(() => parseScanProfile('{"processes": {"win": []}}')).toThrow(/non-empty string array/);
    expect(() => parseScanProfile('{"processes": {"win": [1]}}')).toThrow(/non-empty string array/);
  });
});

describe("parsePattern / indexOfBytes", () => {
  it("decodes hex pairs and finds needles", () => {
    expect([...parsePattern("3F 61")]).toEqual([0x3f, 0x61]);
    expect(() => parsePattern("  ")).toThrow(/empty/);
    const hay = Buffer.from("hello world", "latin1");
    expect(indexOfBytes(hay, Buffer.from("o w", "latin1"))).toBe(4);
    expect(indexOfBytes(hay, Buffer.from("zzz", "latin1"))).toBe(-1);
    expect(indexOfBytes(new Uint8Array(0), patternBytes)).toBe(-1);
  });

  it("handles the edges of the native first-byte search", () => {
    const hay = Buffer.from("hello world", "latin1");
    expect(indexOfBytes(hay, Buffer.from("", "latin1"))).toBe(0); // empty needle
    expect(indexOfBytes(hay, Buffer.from("hello world!", "latin1"))).toBe(-1); // longer than hay
    expect(indexOfBytes(hay, Buffer.from("world", "latin1"))).toBe(6); // match at the very end
    // repeated first byte with a false start before the real match
    expect(indexOfBytes(Buffer.from("aaab", "latin1"), Buffer.from("aab", "latin1"))).toBe(1);
    // needle whose first byte never occurs again after a partial hit
    expect(indexOfBytes(Buffer.from("abababc", "latin1"), Buffer.from("abc", "latin1"))).toBe(4);
  });
});

describe("scanRegion", () => {
  it("rebuilds the authz string from a senpai-style match", () => {
    const r = regionWith("0123456789abcdef01234567", "9876543210");
    expect(scanRegion(r, BUILTIN_PROFILE)).toBe(
      "?accountId=0123456789abcdef01234567&nonce=9876543210",
    );
  });

  it("returns null when the pattern is absent", () => {
    expect(scanRegion(Buffer.from("nothing here at all", "latin1"), BUILTIN_PROFILE)).toBeNull();
  });

  it("returns null when the accountId slot holds garbage", () => {
    const r = Buffer.from("xx?accountId=&nonce=123", "latin1");
    expect(scanRegion(r, BUILTIN_PROFILE)).toBeNull();
  });

  it("stops the nonce at the first non-digit", () => {
    const r = Buffer.from("?accountId=abcdef0123456789abcdef01&nonce=42&x=1", "latin1");
    expect(scanRegion(r, BUILTIN_PROFILE)).toBe("?accountId=abcdef0123456789abcdef01&nonce=42");
  });

  it("tolerates a region that ends mid-nonce", () => {
    const r = Buffer.from("?accountId=abcdef0123456789abcdef01&nonce=12", "latin1");
    expect(scanRegion(r, BUILTIN_PROFILE)).toBe("?accountId=abcdef0123456789abcdef01&nonce=12");
  });
});

describe("pickAuthz — senpai dedup-at-3 heuristic", () => {
  const good = regionWith("a".repeat(24), "111");
  const stale = regionWith("b".repeat(24), "222");

  it("accepts the first candidate seen acceptCount times", async () => {
    const regions = [stale, good, stale, good, good];
    expect(await pickAuthz(regions, BUILTIN_PROFILE)).toBe(
      `?accountId=${"a".repeat(24)}&nonce=111`,
    );
  });

  it("returns null when nothing repeats enough (garbage never wins)", async () => {
    const regions = [stale, good, Buffer.from("junk", "latin1"), good];
    expect(await pickAuthz(regions, BUILTIN_PROFILE)).toBeNull();
  });

  it("honours an overridden acceptCount", async () => {
    const p = { ...BUILTIN_PROFILE, acceptCount: 2 };
    expect(await pickAuthz([stale, stale], p)).toBe(`?accountId=${"b".repeat(24)}&nonce=222`);
  });

  it("consumes an async region stream (the production backend shape)", async () => {
    // The backends yield chunk by chunk and await the event loop in between;
    // pickAuthz must drive that stream without ever blocking the caller.
    async function* stream(): AsyncGenerator<Uint8Array> {
      yield* [stale, good, stale, good, good];
    }
    expect(await pickAuthz(stream(), BUILTIN_PROFILE)).toBe(
      `?accountId=${"a".repeat(24)}&nonce=111`,
    );
    async function* empty(): AsyncGenerator<Uint8Array> {}
    expect(await pickAuthz(empty(), BUILTIN_PROFILE)).toBeNull();
  });
});
