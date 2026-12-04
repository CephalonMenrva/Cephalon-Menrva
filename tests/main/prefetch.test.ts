// main/icons/prefetch.ts — batching + progress semantics (M6.5d).

import { describe, expect, it, vi } from "vitest";
import { prefetchIcons } from "../../main/icons/prefetch";
import type { IconResult } from "../../main/icons/iconCache";

const ok: IconResult = { kind: "ok", data: new Uint8Array([1]) };
const bad: IconResult = { kind: "error", message: "offline" };

function resolver(outcomes: Record<string, IconResult>) {
  return vi.fn(async (slug: string) => outcomes[slug] ?? ok);
}

describe("prefetchIcons", () => {
  it("empty slug list: immediate empty report, no resolve calls", async () => {
    const resolve = resolver({});
    const report = await prefetchIcons([], resolve, { concurrency: 4 });
    expect(report).toEqual({ total: 0, ok: 0, failed: 0 });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("batches by concurrency and reports progress per batch", async () => {
    const progress: Array<[number, number, number]> = [];
    const resolve = resolver({});
    const report = await prefetchIcons(["a.png", "b.png", "c.png", "d.png", "e.png"], resolve, {
      concurrency: 2,
      onProgress: (p, t, f) => progress.push([p, t, f]),
    });
    expect(report).toEqual({ total: 5, ok: 5, failed: 0 });
    expect(resolve).toHaveBeenCalledTimes(5);
    expect(progress.map((x) => x[0])).toEqual([0, 2, 4, 5]);
  });

  it("counts failures from invalid + error results", async () => {
    const resolve = resolver({
      "bad.png": { kind: "invalid" },
      "gone.png": bad,
    });
    const report = await prefetchIcons(["good.png", "bad.png", "gone.png"], resolve, {
      concurrency: 10,
    });
    expect(report).toEqual({ total: 3, ok: 1, failed: 2 });
  });

  it("concurrency < 1 floors to 1 (serial batches)", async () => {
    let live = 0;
    let maxLive = 0;
    const resolve = async () => {
      live++;
      maxLive = Math.max(maxLive, live);
      await Promise.resolve();
      live--;
      return ok;
    };
    await prefetchIcons(["a.png", "b.png", "c.png"], resolve, { concurrency: 0 });
    expect(maxLive).toBe(1);
  });
});
