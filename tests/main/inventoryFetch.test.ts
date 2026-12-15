import { describe, expect, it } from "vitest";
import {
  AuthzCache,
  INVENTORY_URLS,
  InventoryFetchError,
  describeAuthz,
  fetchInventoryJson,
  type FetchLike,
} from "../../main/inventory/fetchService";

const AUTHZ = "?accountId=0123456789abcdef01234567&nonce=42";

describe("describeAuthz", () => {
  it("extracts just the account id, never the nonce", () => {
    expect(describeAuthz(AUTHZ)).toBe("0123456789abcdef01234567");
  });

  it("falls back to 'unknown' when no account id is present", () => {
    expect(describeAuthz("nonsense")).toBe("unknown");
  });
});

describe("fetchInventoryJson", () => {
  it("uses the primary host when it succeeds", async () => {
    const urls: string[] = [];
    const fetchImpl: FetchLike = async (url) => {
      urls.push(url);
      return { ok: true, status: 200, text: async () => '{"Inventory":[]}' };
    };
    expect(await fetchInventoryJson(AUTHZ, fetchImpl)).toBe('{"Inventory":[]}');
    expect(urls).toEqual([INVENTORY_URLS[0] + AUTHZ]);
  });

  it("falls back to mobile.warframe.com on HTTP failure and on network errors", async () => {
    const fetchImpl: FetchLike = async (url) => {
      if (url.startsWith("https://api.")) return { ok: false, status: 503, text: async () => "" };
      return { ok: true, status: 200, text: async () => "ok-mobile" };
    };
    expect(await fetchInventoryJson(AUTHZ, fetchImpl)).toBe("ok-mobile");

    const throwFirst: FetchLike = async (url) => {
      if (url.startsWith("https://api.")) throw new Error("ECONNREFUSED");
      return { ok: true, status: 200, text: async () => "ok2" };
    };
    expect(await fetchInventoryJson(AUTHZ, throwFirst)).toBe("ok2");
  });

  it("throws with both hosts' problems when everything fails", async () => {
    const fetchImpl: FetchLike = async (url) => {
      if (url.startsWith("https://api.")) return { ok: false, status: 401, text: async () => "" };
      throw "boom"; // non-Error rejection too
    };
    await expect(fetchInventoryJson(AUTHZ, fetchImpl)).rejects.toThrow(
      /HTTP 401; https:\/\/mobile\.warframe\.com.*boom/s,
    );
  });

  it("rejects malformed authz strings before touching the network", async () => {
    await expect(
      fetchInventoryJson("accountId=x", async () => {
        throw new Error("must not be called");
      }),
    ).rejects.toThrow(InventoryFetchError);
  });
});

describe("AuthzCache (valid for the lifetime of the game process)", () => {
  const cache = new AuthzCache();

  it("misses before set and across pids", () => {
    expect(cache.get(100)).toBeNull();
    cache.set(100, AUTHZ);
    expect(cache.get(100)).toBe(AUTHZ);
    expect(cache.get(101)).toBeNull(); // other pid never sees it
    expect(cache.get(100)).toBe(AUTHZ); // a miss does not evict
    cache.set(101, "?accountId=other&nonce=1"); // game restarted
    expect(cache.get(100)).toBeNull(); // old pid invalidated by the new one
  });

  it("clear() drops the entry", () => {
    cache.set(100, AUTHZ);
    cache.clear();
    expect(cache.get(100)).toBeNull();
  });
});
