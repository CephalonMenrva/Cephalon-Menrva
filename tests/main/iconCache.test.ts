// main/icons/iconCache.ts — pure cache logic (M6.5d).

import { describe, expect, it, vi } from "vitest";
import {
  ICON_BASE_DEFAULT,
  ICON_SCHEME,
  iconFileName,
  iconImgUrl,
  iconSourceUrl,
  NegativeCache,
  parseIconUrl,
  resolveIcon,
  type IconDeps,
} from "../../main/icons/iconCache";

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
  it("accepts flat png slugs only", () => {
    expect(iconFileName("Ash.png")).toBe("Ash.png");
    expect(iconFileName("acceltra_prime.png")).toBe("acceltra_prime.png");
    expect(iconFileName("a-b.c.png")).toBe("a-b.c.png");
  });

  it("rejects traversal, paths, other extensions and oversized names", () => {
    expect(iconFileName("../../etc/passwd.png")).toBeNull();
    expect(iconFileName("sub/Ash.png")).toBeNull();
    expect(iconFileName("Ash.jpg")).toBeNull();
    expect(iconFileName("Ash.PNG")).toBeNull();
    expect(iconFileName("".padStart(100, "a") + ".png")).toBeNull();
  });
});

describe("iconSourceUrl", () => {
  it("joins the default WFM asset base", () => {
    expect(iconSourceUrl("Ash.png")).toBe(ICON_BASE_DEFAULT + "Ash.png");
    expect(ICON_SCHEME).toBe("wfc-icon");
  });

  it("honors a custom base (WFC_ICON_BASE override)", () => {
    expect(iconSourceUrl("Ash.png", "http://localhost:8787/")).toBe(
      "http://localhost:8787/Ash.png",
    );
  });
});

describe("parseIconUrl / iconImgUrl", () => {
  it("round-trips a slug through the protocol URL", () => {
    expect(parseIconUrl(iconImgUrl("AshPrime.png"))).toBe("AshPrime.png");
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
    expect(d.fetchImpl).not.toHaveBeenCalled();
  });

  it("serves cached files without fetching", async () => {
    const hit = new Uint8Array([9, 9]);
    const d = deps({ readFile: async () => hit });
    const r = await resolveIcon("Ash.png", d);
    expect(r).toEqual({ kind: "ok", data: hit });
    expect(d.fetchImpl).not.toHaveBeenCalled();
  });

  it("empty cache files count as a miss (re-download after partial write)", async () => {
    const d = deps({ readFile: async () => new Uint8Array(0) });
    const r = await resolveIcon("Ash.png", d);
    expect(r.kind).toBe("ok");
    expect(d.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("fetches, writes to cache and returns bytes on miss", async () => {
    const written: Array<[string, Uint8Array]> = [];
    const d = deps({
      writeFile: async (p, data) => void written.push([p, data]),
      fetchImpl: fakeFetch(new Uint8Array([7, 7, 7]).buffer),
    });
    const r = await resolveIcon("Ash.png", d);
    expect(r).toEqual({ kind: "ok", data: new Uint8Array([7, 7, 7]) });
    expect(written).toEqual([["/cache/Ash.png", new Uint8Array([7, 7, 7])]]);
  });

  it("network errors go to the negative cache", async () => {
    const negative = new NegativeCache();
    const d = deps({ fetchImpl: vi.fn().mockRejectedValue(new Error("offline")), negative });
    expect(await resolveIcon("Ash.png", d)).toEqual({ kind: "error", message: "offline" });
    expect(negative.has("Ash.png")).toBe(true);
    // second call short-circuits without touching the network again
    const r2 = await resolveIcon("Ash.png", d);
    expect(r2).toEqual({ kind: "error", message: "cached failure" });
    expect(d.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("non-Error throw values stringify into the message", async () => {
    const d = deps({ fetchImpl: vi.fn().mockRejectedValue("boom") });
    expect(await resolveIcon("Ash.png", d)).toEqual({ kind: "error", message: "boom" });
  });

  it("HTTP failures are cached as failures with the status", async () => {
    const negative = new NegativeCache();
    const d = deps({ fetchImpl: fakeFetch(new ArrayBuffer(0), false, 404), negative });
    expect(await resolveIcon("Ash.png", d)).toEqual({ kind: "error", message: "HTTP 404" });
    expect(negative.size).toBe(1);
  });
});
