import { describe, expect, it } from "vitest";
import { bestAuthz, createAuthzCollector, parseLoginResponseAt } from "../../main/scan/loginAuthz";
import { BUILTIN_PROFILE } from "../../main/scan/profile";

const ACC = "abcdef0123456789abcdef01";
const LOGIN_NONCE = "4294967296123456789";
const LOGIN_AUTHZ = `?accountId=${ACC}&nonce=${LOGIN_NONCE}`;
const NONCE_AT = (buf: Uint8Array) => buf.indexOf('"Nonce":');

// Shape of login.php's response as the 2026.12.08.23.26 client keeps it in memory.
function loginResponse(id = ACC, gap = 700): string {
  return (
    `{"Groups":[],"ReferCode":"AAAA-BBBB-CCCC","Nonce":${LOGIN_NONCE},` +
    `"BuildLabel":"2026.12.08.23.26/abc","CrossPlatformAllowed":true,"pad":"${"x".repeat(gap)}",` +
    `"HUB":"https://arbiter.warframe.com/api/","id":"${id}","TwitchAuthToken":"t"}`
  );
}

describe("parseLoginResponseAt", () => {
  it("builds the auth query from the login response's Nonce and id", () => {
    const buf = Buffer.from(loginResponse(), "latin1");
    expect(parseLoginResponseAt(buf, NONCE_AT(buf))).toEqual({
      authz: LOGIN_AUTHZ,
      rejection: null,
    });
  });

  it("normalizes an uppercase account id", () => {
    const buf = Buffer.from(loginResponse(ACC.toUpperCase()), "latin1");
    expect(parseLoginResponseAt(buf, NONCE_AT(buf)).authz).toBe(LOGIN_AUTHZ);
  });

  it("finds an id that comes before the Nonce", () => {
    const text = `{"id":"${ACC}","Groups":[]}{"Nonce":${LOGIN_NONCE},"BuildLabel":"x"}`;
    const buf = Buffer.from(text, "latin1");
    expect(parseLoginResponseAt(buf, NONCE_AT(buf)).authz).toBe(LOGIN_AUTHZ);
  });

  it("does not take an id from across a NUL, which is other memory", () => {
    // forward: NUL between the digits and the key
    const ahead = Buffer.from(
      `{"Nonce":${LOGIN_NONCE},"BuildLabel":"x"}\u0000\u0000"id":"${ACC}"`,
      "latin1",
    );
    expect(parseLoginResponseAt(ahead, NONCE_AT(ahead))).toEqual({
      authz: null,
      rejection: "missingLoginId",
    });
    // backward: NUL between the key and the anchor
    const behind = Buffer.from(
      `{"id":"${ACC}","g":0}\u0000{"Nonce":${LOGIN_NONCE},"BuildLabel":"x"}`,
      "latin1",
    );
    expect(parseLoginResponseAt(behind, NONCE_AT(behind)).rejection).toBe("missingLoginId");
  });

  it("skips ids that are not 24 hex digits and keeps looking forward", () => {
    const text =
      `{"Nonce":${LOGIN_NONCE},"BuildLabel":"x","id":"${"z".repeat(24)}",` +
      `"id":"${"a".repeat(23)}","id":"${ACC}"}`; // 23 hex + quote fails too
    const buf = Buffer.from(text, "latin1");
    expect(parseLoginResponseAt(buf, NONCE_AT(buf)).authz).toBe(LOGIN_AUTHZ);
  });

  it("keeps looking backward past a malformed id", () => {
    const text =
      `{"id":"${ACC}","g":0}{"id":"${"z".repeat(24)}"}` +
      `{"Nonce":${LOGIN_NONCE},"BuildLabel":"x"}`;
    const buf = Buffer.from(text, "latin1");
    expect(parseLoginResponseAt(buf, NONCE_AT(buf)).authz).toBe(LOGIN_AUTHZ);
  });

  it("ignores an id key the view end truncates", () => {
    // "id":" found, but fewer than 24 bytes + closing quote remain in the view
    const buf = Buffer.from(`"Nonce":${LOGIN_NONCE},"BuildLabel":"x","id":"${"abcdef"}`, "latin1");
    expect(parseLoginResponseAt(buf, 0)).toEqual({
      authz: null,
      rejection: "missingLoginId",
    });
  });

  it("rejects a key that is not the login Nonce marker", () => {
    const buf = Buffer.from(loginResponse(), "latin1");
    expect(parseLoginResponseAt(buf, 0)).toEqual({
      authz: null,
      rejection: "notLoginResponse",
    });
    // marker bytes present but wrong ("Noncx") — same category
    const wrong = Buffer.from(`"Noncx":1,"BuildLabel":"x"`, "latin1");
    expect(parseLoginResponseAt(wrong, 0).rejection).toBe("notLoginResponse");
    // marker cut by the view end
    const cut = Buffer.from(`xx "Nonc`, "latin1");
    expect(parseLoginResponseAt(cut, 3).rejection).toBe("notLoginResponse");
  });

  it("rejects an empty or overlong nonce as not a login response", () => {
    // non-digit right after the marker; Discord RPC's shape stays out
    const empty = Buffer.from(`{"nonce":null,"id":"${ACC}"}`, "latin1");
    expect(parseLoginResponseAt(empty, 0).rejection).toBe("notLoginResponse");
    const emptyRun = Buffer.from(`"Nonce":,"BuildLabel":"x"`, "latin1");
    expect(parseLoginResponseAt(emptyRun, 0).rejection).toBe("notLoginResponse");
    // no digits at all and the view ends: same category (the reference collapses them)
    const atEnd = Buffer.from(`"Nonce":`, "latin1");
    expect(parseLoginResponseAt(atEnd, 0).rejection).toBe("notLoginResponse");
    // overlong: 25 digits
    const long = Buffer.from(`"Nonce":${"1".repeat(25)},"BuildLabel":"x"`, "latin1");
    expect(parseLoginResponseAt(long, 0).rejection).toBe("notLoginResponse");
  });

  it("accepts a nonce at the 24-digit limit", () => {
    const nonce = "123456789012345678901234";
    const buf = Buffer.from(`"Nonce":${nonce},"BuildLabel":"x","id":"${ACC}"`, "latin1");
    expect(parseLoginResponseAt(buf, 0).authz).toBe(`?accountId=${ACC}&nonce=${nonce}`);
  });

  it("reports a truncated tail distinctly from a foreign key", () => {
    // digits, then the view ends mid-tail
    const cut = Buffer.from(`"Nonce":${LOGIN_NONCE},"BuildL`, "latin1");
    expect(parseLoginResponseAt(cut, 0)).toEqual({ authz: null, rejection: "truncated" });
    // digits, then the view ends right after them
    const noTail = Buffer.from(`"Nonce":${LOGIN_NONCE}`, "latin1");
    expect(parseLoginResponseAt(noTail, 0).rejection).toBe("truncated");
    // full-length tail but the wrong key
    const wrong = Buffer.from(`"Nonce":${LOGIN_NONCE},"BuildLabeX":"x"`, "latin1");
    expect(parseLoginResponseAt(wrong, 0).rejection).toBe("notLoginResponse");
  });

  it("does not take an id beyond the search window, in either direction", () => {
    // id ~9000 bytes ahead of the Nonce (the gap pushes it past 8 KiB)
    const ahead = Buffer.from(loginResponse(ACC, 9000), "latin1");
    expect(parseLoginResponseAt(ahead, NONCE_AT(ahead))).toEqual({
      authz: null,
      rejection: "missingLoginId",
    });
    // id ~9000 bytes behind the anchor
    const behind = Buffer.from(
      `{"id":"${ACC}"}${"x".repeat(9000)}{"Nonce":${LOGIN_NONCE},"BuildLabel":"x"}`,
      "latin1",
    );
    expect(parseLoginResponseAt(behind, NONCE_AT(behind)).rejection).toBe("missingLoginId");
  });
});

describe("bestAuthz", () => {
  const OTHER = `?accountId=${"f".repeat(24)}&nonce=99`;

  it("accepts one well-formed match", () => {
    expect(bestAuthz(new Map([[LOGIN_AUTHZ, 1]]))).toEqual({
      authz: LOGIN_AUTHZ,
      hits: 1,
      ambiguous: false,
    });
  });

  it("picks the most frequent match", () => {
    const counts = new Map([
      [LOGIN_AUTHZ, 1],
      [OTHER, 3],
    ]);
    expect(bestAuthz(counts)).toEqual({ authz: OTHER, hits: 3, ambiguous: false });
  });

  it("returns null on an empty tally", () => {
    expect(bestAuthz(new Map())).toEqual({ authz: null, hits: 0, ambiguous: false });
  });

  it("rejects distinct candidates tied for the highest count", () => {
    const counts = new Map([
      [LOGIN_AUTHZ, 2],
      [OTHER, 2],
    ]);
    expect(bestAuthz(counts)).toEqual({ authz: null, hits: 2, ambiguous: true });
  });

  it("accepts a unique leader after a lower-count tie", () => {
    const leader = `?accountId=${"e".repeat(24)}&nonce=7`;
    const counts = new Map([
      [LOGIN_AUTHZ, 2],
      [OTHER, 2],
      [leader, 3],
    ]);
    expect(bestAuthz(counts)).toEqual({ authz: leader, hits: 3, ambiguous: false });
  });

  it("ignores zero-count entries", () => {
    expect(bestAuthz(new Map([[LOGIN_AUTHZ, 0]]))).toEqual({
      authz: null,
      hits: 0,
      ambiguous: false,
    });
  });
});

describe("createAuthzCollector", () => {
  const QUERY_AUTHZ = `?accountId=${"a".repeat(24)}&nonce=111`;
  const queryChunk = Buffer.from(`?accountId=${"a".repeat(24)}&nonce=111\u0000`, "latin1");
  /** One login response padded so its ±8 KiB window fits inside `chunk`. */
  function responseChunk(text: string, pad = 9000): Buffer {
    return Buffer.from(`${"x".repeat(pad)}${text}`, "latin1");
  }

  it("collects both signal kinds in a single walk", () => {
    // The query string alone is below acceptCount; the login response must win.
    const chunk = Buffer.from(
      `?accountId=${"a".repeat(24)}&nonce=111\u0000${loginResponse()}`,
      "latin1",
    );
    const collector = createAuthzCollector(BUILTIN_PROFILE);
    collector.feed(chunk);
    expect(collector.primaryDone).toBe(false);
    expect(collector.resolve()).toEqual({ authz: LOGIN_AUTHZ, source: "login" });
  });

  it("lets the primary acceptCount winner beat the login rebuild", () => {
    const profile = { ...BUILTIN_PROFILE, acceptCount: 2 };
    const collector = createAuthzCollector(profile);
    expect(collector.primaryDone).toBe(false);
    collector.feed(queryChunk);
    expect(collector.primaryDone).toBe(false);
    collector.feed(queryChunk);
    expect(collector.primaryDone).toBe(true);
    collector.feed(responseChunk(loginResponse()));
    expect(collector.resolve()).toEqual({ authz: QUERY_AUTHZ, source: "query" });
  });

  it("counts a marker shown again by the carry-over once", () => {
    // Response A sits in chunk 1 and again in chunk 2's carry; a competing
    // response B makes the tally observable: deduped => 1 vs 1 tie => null,
    // double-counted => A leads 2 vs 1 and would win.
    const collector = createAuthzCollector(BUILTIN_PROFILE);
    collector.feed(responseChunk(loginResponse(ACC)));
    collector.feed(responseChunk(loginResponse("b".repeat(24))));
    expect(collector.resolve()).toEqual({ authz: null, source: "login" });
  });

  it("reads a Nonce marker straddling a chunk boundary", () => {
    const collector = createAuthzCollector(BUILTIN_PROFILE);
    // chunk 1 ends 5 bytes into the marker; the carry keeps them whole in chunk 2.
    collector.feed(Buffer.from(`${"x".repeat(9000)}"Nonc`, "latin1"));
    collector.feed(
      Buffer.from(
        `e":${LOGIN_NONCE},"BuildLabel":"2026.12.08.23.26/abc","id":"${ACC}","t":1}${"y".repeat(8300)}`,
        "latin1",
      ),
    );
    expect(collector.resolve()).toEqual({ authz: LOGIN_AUTHZ, source: "login" });
  });

  it("finds the login response when its id is in a later chunk than its Nonce", () => {
    const collector = createAuthzCollector(BUILTIN_PROFILE);
    // The anchor lands in the last 8 KiB of chunk 1, so its forward window is
    // incomplete there and must be finished from chunk 2.
    collector.feed(
      Buffer.from(`${"x".repeat(8000)}{"Nonce":${LOGIN_NONCE},"BuildLabel":"abc",`, "latin1"),
    );
    collector.feed(
      Buffer.from(`"pad":"${"x".repeat(100)}","id":"${ACC}","x":1}${"z".repeat(8100)}`, "latin1"),
    );
    expect(collector.resolve()).toEqual({ authz: LOGIN_AUTHZ, source: "login" });
  });

  it("clamps a deferred anchor to the bytes actually read when the walk ends", () => {
    // The id is already in the stashed bytes, but the window never completes.
    const found = createAuthzCollector(BUILTIN_PROFILE);
    found.feed(responseChunk(loginResponse()));
    expect(found.resolve()).toEqual({ authz: LOGIN_AUTHZ, source: "login" });
    // No id anywhere near the anchor: the clamped parse rejects it.
    const missing = createAuthzCollector(BUILTIN_PROFILE);
    missing.feed(
      Buffer.from(`${"x".repeat(8000)}{"Nonce":${LOGIN_NONCE},"BuildLabel":"abc",`, "latin1"),
    );
    expect(missing.resolve()).toEqual({ authz: null, source: "login" });
    // The window completes on a later feed, but still holds no id.
    const completed = createAuthzCollector(BUILTIN_PROFILE);
    completed.feed(
      Buffer.from(`${"x".repeat(8000)}{"Nonce":${LOGIN_NONCE},"BuildLabel":"abc",`, "latin1"),
    );
    completed.feed(Buffer.from(`${"y".repeat(8300)}`, "latin1"));
    expect(completed.resolve()).toEqual({ authz: null, source: "login" });
  });

  it("caps how many anchors it goes back and reads", () => {
    // 64 junk "Nonce": keys fill the cap; the 65th (the only valid response)
    // is never read, exactly like the reference's MAX_LOGIN_ANCHORS.
    const junk = `"Nonce":null,`.repeat(64);
    const collector = createAuthzCollector(BUILTIN_PROFILE);
    collector.feed(Buffer.from(`${junk}${loginResponse()}`, "latin1"));
    expect(collector.resolve()).toEqual({ authz: null, source: "login" });
  });

  it("rejects two login responses tied for the most frequent auth", () => {
    const collector = createAuthzCollector(BUILTIN_PROFILE);
    collector.feed(responseChunk(loginResponse(ACC)));
    collector.feed(responseChunk(loginResponse("b".repeat(24))));
    expect(collector.resolve()).toEqual({ authz: null, source: "login" });
  });

  it("skips a complete-window anchor that is not a login response", () => {
    const collector = createAuthzCollector(BUILTIN_PROFILE);
    // The anchor's ±8 KiB window is whole inside this one chunk, so it parses
    // immediately — and the foreign "Nonce": key (Discord RPC shape) is rejected.
    collector.feed(
      Buffer.from(
        `${"x".repeat(9000)}"Nonce":null,"BuildLabel":"other"${"y".repeat(8300)}`,
        "latin1",
      ),
    );
    expect(collector.resolve()).toEqual({ authz: null, source: "login" });
  });

  it("resolves null on an empty walk", () => {
    const collector = createAuthzCollector(BUILTIN_PROFILE);
    expect(collector.resolve()).toEqual({ authz: null, source: "login" });
  });
});
