// main/icons/iconCache.ts — pure cache logic (M6.5d).

import { describe, expect, it, vi } from "vitest";
import {
  ICON_BASE_DEFAULT,
  ICON_SCHEME,
  iconFileName,
  iconImgUrl,
  iconSourceUrl,
  NegativeCache,
  parseIconHashes,
  parseIconUrl,
  PUBLIC_EXPORT_BASE_DEFAULT,
  publicExportUrl,
  resolveIcon,
  type IconDeps,
} from "../../main/icons/iconCache";

const ASH = "/Lotus/Interface/Icons/StoreIcons/Warframes/Ash.png";

function fakeFetch(body: ArrayBuffer, ok = true, status = 200) {
  return vi.fn().mockResolvedValue({ ok, status, arrayBuffer: async () => body });
}

function deps(over: Partial<IconDeps> = {}): IconDeps {
  return {
    cachePathFor: (f) => `/cache/${f}`,
    readFile: async () => null,
    writeFile: async () => undefined,
    fetchImpl: fakeFetch(new Uint8Array([1, 2]).buffer),
    ...over,
  };
}

describe("iconFileName", () => {
  it("flattens DE asset paths so cross-folder basename collisions can't clash", () => {
    expect(iconFileName(ASH)).toBe("Lotus_Interface_Icons_StoreIcons_Warframes_Ash.png");
    expect(iconFileName("/Ash.png")).toBe("Ash.png");
    expect(iconFileName("/Lotus/Weapons/Tenno/Melee/Amphis.png")).toBe(
      "Lotus_Weapons_Tenno_Melee_Amphis.png",
    );
    expect(iconFileName("/Lotus/Interface/a-b.c.png")).toBe("Lotus_Interface_a-b.c.png");
  });

  it("rejects traversal, extensionless, other extensions and oversized names", () => {
    expect(iconFileName("Ash.png")).toBeNull(); // no leading slash
    expect(iconFileName("/../etc/passwd.png")).toBeNull();
    expect(iconFileName("/a/b/c/d/e/f/g/h/i/j/k.png")).toBeNull(); // >10 segments
    expect(iconFileName("/sub/Ash.jpg")).toBeNull();
    expect(iconFileName("/Ash.PNG")).toBeNull();
    expect(iconFileName("/" + "a".repeat(97) + ".png")).toBeNull(); // >96-char segment
    expect(iconFileName("/" + Array(9).fill("a".repeat(96)).join("/") + "/x.png")).toBeNull(); // >200 flattened
  });
});

describe("iconSourceUrl", () => {
  it("joins the browse.wf asset base", () => {
    expect(iconSourceUrl(ASH)).toBe(ICON_BASE_DEFAULT + ASH);
    expect(ICON_SCHEME).toBe("wfc-icon");
  });

  it("normalizes a custom base's trailing slash (WFC_ICON_BASE override)", () => {
    expect(iconSourceUrl(ASH, "http://localhost:8787/")).toBe("http://localhost:8787" + ASH);
  });
});

describe("publicExportUrl", () => {
  const HASH = "00_VgbHfTbUXTP2KiDkzvlqlQ";

  it("produces DE's verified hash-addressed URL, /PublicExport segment intact", () => {
    // Exact shape verified against browse.wf's resolver + a live probe: the
    // "/PublicExport" asset root is mandatory — the bare origin 404s.
    expect(publicExportUrl(ASH, HASH)).toBe(
      "https://content.warframe.com/PublicExport/Lotus/Interface/Icons/StoreIcons/Warframes/Ash.png!" +
        HASH,
    );
  });

  it("joins DE's hash-addressed CDN base with slug!hash", () => {
    expect(publicExportUrl(ASH, HASH)).toBe(PUBLIC_EXPORT_BASE_DEFAULT + ASH + "!" + HASH);
  });

  it("normalizes a custom base's trailing slash (WFC_ICON_FALLBACK_BASE)", () => {
    expect(publicExportUrl(ASH, HASH, "http://localhost:8787/")).toBe(
      "http://localhost:8787" + ASH + "!" + HASH,
    );
  });
});

describe("parseIconHashes", () => {
  it("keeps well-formed slug -> hash pairs", () => {
    const m = parseIconHashes({
      "/Lotus/a/Ash.png": "00_abc",
      "/Lotus/b/B.png": "00_x-y+z.w",
    });
    expect(m.get("/Lotus/a/Ash.png")).toBe("00_abc");
    expect(m.get("/Lotus/b/B.png")).toBe("00_x-y+z.w");
  });

  it("drops malformed entries and non-object payloads", () => {
    expect(parseIconHashes(null).size).toBe(0);
    expect(parseIconHashes("nope").size).toBe(0);
    const m = parseIconHashes({
      "Lotus/a/Ash.png": "00_abc", // no leading slash
      "/Lotus/a/Ash2.png": 42, // non-string hash
      "/Lotus/a/B.png": "bad hash!", // illegal chars
      "/Lotus/a/C.png": "0", // too short
      "/Lotus/a/D.png": "00_ok",
    });
    expect([...m.keys()]).toEqual(["/Lotus/a/D.png"]);
  });
});

describe("parseIconUrl / iconImgUrl", () => {
  it("round-trips a DE asset path through the protocol URL", () => {
    expect(parseIconUrl(iconImgUrl(ASH))).toBe(ASH);
    expect(iconImgUrl(ASH)).toBe(
      "wfc-icon://static/Lotus/Interface/Icons/StoreIcons/Warframes/Ash.png",
    );
  });

  it("round-trips paths with spaces and symbols", () => {
    const slug = "/Lotus/Interface/Icons/StoreIcons/Ack & Brunt.png";
    expect(parseIconUrl(iconImgUrl(slug))).toBe(slug);
  });

  it("rejects malformed or foreign URLs", () => {
    expect(parseIconUrl("not a url")).toBeNull();
    expect(parseIconUrl("https://example.com/Ash.png")).toBeNull();
    expect(parseIconUrl("wfc-icon://otherhost/Ash.png")).toBeNull();
    expect(parseIconUrl("wfc-icon://static")).toBeNull(); // authority with no path
    expect(parseIconUrl("wfc-icon://static/%ZZ.png")).toBeNull();
  });
});

describe("NegativeCache", () => {
  it("tracks and clears failed slugs", () => {
    const c = new NegativeCache();
    expect(c.size).toBe(0);
    c.add("Ash.png");
    expect(c.has("Ash.png")).toBe(true);
    expect(c.size).toBe(1);
    c.clear();
    expect(c.has("Ash.png")).toBe(false);
  });
});

describe("resolveIcon", () => {
  it("invalid slugs never touch disk or network", async () => {
    const d = deps();
    expect(await resolveIcon("../x.png", d)).toEqual({ kind: "invalid" });
    expect(await resolveIcon("Ash.png", d)).toEqual({ kind: "invalid" }); // missing leading slash
    expect(d.fetchImpl).not.toHaveBeenCalled();
  });

  it("serves cached files without fetching", async () => {
    const hit = new Uint8Array([9, 9]);
    const d = deps({ readFile: async () => hit });
    const r = await resolveIcon("/Ash.png", d);
    expect(r).toEqual({ kind: "ok", data: hit });
    expect(d.fetchImpl).not.toHaveBeenCalled();
  });

  it("empty cache files count as a miss (re-download after partial write)", async () => {
    const d = deps({ readFile: async () => new Uint8Array(0) });
    const r = await resolveIcon("/Ash.png", d);
    expect(r.kind).toBe("ok");
    expect(d.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("fetches by full path, caches under the flattened name, returns bytes", async () => {
    const written: Array<[string, Uint8Array]> = [];
    const fetched: string[] = [];
    const d = deps({
      writeFile: async (p, data) => void written.push([p, data]),
      fetchImpl: vi.fn(async (url: string) => {
        fetched.push(url);
        return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([7, 7, 7]).buffer };
      }),
    });
    const r = await resolveIcon(ASH, d);
    expect(r).toEqual({ kind: "ok", data: new Uint8Array([7, 7, 7]) });
    expect(fetched).toEqual([ICON_BASE_DEFAULT + ASH]);
    expect(written).toEqual([
      ["/cache/Lotus_Interface_Icons_StoreIcons_Warframes_Ash.png", new Uint8Array([7, 7, 7])],
    ]);
  });

  it("network errors go to the negative cache", async () => {
    const negative = new NegativeCache();
    const d = deps({ fetchImpl: vi.fn().mockRejectedValue(new Error("offline")), negative });
    expect(await resolveIcon("/Ash.png", d)).toEqual({ kind: "error", message: "offline" });
    expect(negative.has("/Ash.png")).toBe(true);
    // second call short-circuits without touching the network again
    const r2 = await resolveIcon("/Ash.png", d);
    expect(r2).toEqual({ kind: "error", message: "cached failure" });
    expect(d.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("non-Error throw values stringify into the message", async () => {
    const d = deps({ fetchImpl: vi.fn().mockRejectedValue("boom") });
    expect(await resolveIcon("/Ash.png", d)).toEqual({ kind: "error", message: "boom" });
  });

  it("HTTP failures are cached as failures with the status", async () => {
    const negative = new NegativeCache();
    const d = deps({ fetchImpl: fakeFetch(new ArrayBuffer(0), false, 404), negative });
    expect(await resolveIcon("/Ash.png", d)).toEqual({ kind: "error", message: "HTTP 404" });
    expect(negative.size).toBe(1);
  });
});

describe("resolveIcon DE CDN fallback", () => {
  const HASH = "00_VgbHfTbUXTP2KiDkzvlqlQ";
  const hashDeps = (over: Partial<IconDeps> = {}): IconDeps =>
    deps({ hashOf: (s) => (s === ASH ? HASH : null), ...over });

  it("falls back to the hash-addressed CDN when the mirror 404s, then caches", async () => {
    const fetched: string[] = [];
    const written: string[] = [];
    const d = hashDeps({
      fetchImpl: vi.fn(async (url: string) => {
        fetched.push(url);
        return url.includes("!")
          ? { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([5, 5]).buffer }
          : { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
      }),
      writeFile: async (p: string) => void written.push(p),
    });
    const r = await resolveIcon(ASH, d);
    expect(r).toEqual({ kind: "ok", data: new Uint8Array([5, 5]) });
    expect(fetched).toEqual([
      ICON_BASE_DEFAULT + ASH,
      PUBLIC_EXPORT_BASE_DEFAULT + ASH + "!" + HASH,
    ]);
    expect(written).toEqual(["/cache/Lotus_Interface_Icons_StoreIcons_Warframes_Ash.png"]);
  });

  it("negative-caches only after every source fails, joining the messages", async () => {
    const negative = new NegativeCache();
    const d = hashDeps({ fetchImpl: fakeFetch(new ArrayBuffer(0), false, 404), negative });
    expect(await resolveIcon(ASH, d)).toEqual({
      kind: "error",
      message: "HTTP 404; HTTP 404",
    });
    expect(negative.has(ASH)).toBe(true);
  });

  it("a mirror network error still tries the CDN", async () => {
    const d = hashDeps({
      fetchImpl: vi
        .fn()
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          arrayBuffer: async () => new Uint8Array([6]).buffer,
        }),
    });
    expect(await resolveIcon(ASH, d)).toEqual({ kind: "ok", data: new Uint8Array([6]) });
  });

  it("skips the fallback when the slug has no hash (mirror-only behavior)", async () => {
    const d = deps({
      hashOf: () => null,
      fetchImpl: fakeFetch(new ArrayBuffer(0), false, 404),
    });
    expect(await resolveIcon(ASH, d)).toEqual({ kind: "error", message: "HTTP 404" });
    expect(d.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("cache hit wins even when a hash is known", async () => {
    const d = hashDeps({ readFile: async () => new Uint8Array([1]) });
    expect(await resolveIcon(ASH, d)).toEqual({ kind: "ok", data: new Uint8Array([1]) });
    expect(d.fetchImpl).not.toHaveBeenCalled();
  });
});
