import { describe, expect, it } from "vitest";
import { loadDropData, type DropFetchDeps } from "../../main/data/dropFetch";
import type { RawDropData } from "../../main/data/dropData";

const sampleData: RawDropData = { sortieRewards: [{ itemName: "Ash Blade", chance: 25 }] };

interface FetchCall {
  url: string;
  reply: () => { ok: boolean; status?: number; json: () => Promise<unknown> };
}

function makeDeps(overrides: Partial<DropFetchDeps> = {}) {
  const writes: Array<{ path: string; content: string }> = [];
  const routes: Record<string, FetchCall["reply"]> = {
    "https://drops.warframestat.us/data/info.json": () => ({
      ok: true,
      json: async () => ({ hash: "abc123" }),
    }),
    "https://drops.warframestat.us/data/all.json": () => ({
      ok: true,
      json: async () => sampleData,
    }),
  };
  const deps: DropFetchDeps = {
    cachePath: "cache.json",
    fetchImpl: async (url) => {
      const route = routes[url];
      if (!route) throw new Error(`unrouted ${url}`);
      return route();
    },
    readFile: async () => null,
    writeFile: async (path, content) => void writes.push({ path, content }),
    now: () => new Date("2026-12-02T12:00:00Z"),
    ...overrides,
  };
  return { deps, writes, routes };
}

const cacheJson = (hash: string, fetchedAt = "2026-12-02T11:59:00Z") =>
  JSON.stringify({ hash, fetchedAt, data: { sortieRewards: [{ itemName: "Cached Only" }] } });

describe("loadDropData", () => {
  it("fetches everything when no cache exists, and writes the cache", async () => {
    const { deps, writes } = makeDeps();
    const res = await loadDropData(deps);
    expect(res).toMatchObject({ fromCache: false, hash: "abc123" });
    expect(res.data).toBe(sampleData);
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0].content)).toMatchObject({ hash: "abc123" });
  });

  it("serves the cache when the info hash matches and cache is fresh", async () => {
    const { deps } = makeDeps({ readFile: async () => cacheJson("abc123") });
    const res = await loadDropData(deps);
    expect(res.fromCache).toBe(true);
    expect(res.data).toEqual({ sortieRewards: [{ itemName: "Cached Only" }] });
  });

  it("refetches when the hash changed", async () => {
    const { deps, writes } = makeDeps({ readFile: async () => cacheJson("old-hash") });
    const res = await loadDropData(deps);
    expect(res.fromCache).toBe(false);
    expect(writes[0].content).toContain("abc123");
  });

  it("refetches when the cache exceeds maxAgeMs", async () => {
    const { deps } = makeDeps({
      readFile: async () => cacheJson("abc123", "2026-12-02T11:00:00Z"),
      maxAgeMs: 60_000,
    });
    expect((await loadDropData(deps)).fromCache).toBe(false);
  });

  it("refetches when cache fetchedAt is unparseable", async () => {
    const { deps } = makeDeps({ readFile: async () => cacheJson("abc123", "not-a-date") });
    expect((await loadDropData(deps)).fromCache).toBe(false);
  });

  it("treats corrupt or shape-invalid caches as absent", async () => {
    for (const text of ["{not json", JSON.stringify({ hash: 42 }), JSON.stringify({ hash: "h" })]) {
      const { deps } = makeDeps({ readFile: async () => text });
      expect((await loadDropData(deps)).fromCache).toBe(false);
    }
  });

  it("falls back to the stale cache when both fetches fail (offline)", async () => {
    const { deps } = makeDeps({
      readFile: async () => cacheJson("abc123"),
      fetchImpl: async () => {
        throw new Error("offline");
      },
    });
    const res = await loadDropData(deps);
    expect(res).toMatchObject({ fromCache: true, hash: "abc123" });
  });

  it("throws when offline with no cache", async () => {
    const { deps } = makeDeps({
      fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }),
    });
    await expect(loadDropData(deps)).rejects.toThrow(/no cache at cache.json/);
  });

  it("caches an empty hash when info.json is unreachable but all.json works", async () => {
    const { deps, writes, routes } = makeDeps();
    routes["https://drops.warframestat.us/data/info.json"] = () => ({
      ok: false,
      json: async () => ({}),
    });
    const res = await loadDropData(deps);
    expect(res.fromCache).toBe(false);
    expect(res.hash).toBeNull();
    expect(JSON.parse(writes[0].content).hash).toBe("");
  });

  it("survives cache write failures", async () => {
    const { deps } = makeDeps({
      writeFile: async () => {
        throw new Error("EACCES");
      },
    });
    expect((await loadDropData(deps)).fromCache).toBe(false);
  });

  it("handles hash-less info body, status-less failures, and default clock", async () => {
    const { deps } = makeDeps({
      now: undefined,
      fetchImpl: async (url) =>
        url.endsWith("info.json")
          ? { ok: true, json: async () => ({ notHash: true }) }
          : { ok: false, json: async () => ({}) },
    });
    await expect(loadDropData(deps)).rejects.toThrow(/drop data unavailable/);
  });
});
