/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { RelicView } from "../../shared/api";
import { useRelics } from "../../src/app/useRelics";
import { clearBridge } from "./completionFixtures";

const VIEW: RelicView = {
  hasInventory: false,
  totalTables: 0,
  ownedTables: 0,
  neededTables: 0,
  byTier: [],
  entries: [],
};

afterEach(clearBridge);

describe("useRelics hook (M6.1c)", () => {
  it("no bridge -> done loading, empty view", async () => {
    clearBridge();
    const { result } = renderHook(() => useRelics());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.view).toBeNull();
  });

  it("loads the view and refetches when the inventory changes", async () => {
    let n = 0;
    let push = (): void => undefined;
    Object.defineProperty(window, "api", {
      configurable: true,
      value: {
        getRelicView: async () => ({ ...VIEW, totalTables: ++n }),
        onInventoryStatus: (cb: () => void) => {
          push = cb;
          return () => undefined;
        },
      },
    });
    const { result } = renderHook(() => useRelics());
    await waitFor(() => expect(result.current.view?.totalTables).toBe(1));
    push(); // inventory status update -> tick -> refetch
    await waitFor(() => expect(result.current.view?.totalTables).toBe(2));
  });

  it("failed loads surface an error instead of spinning forever", async () => {
    // Regression guard: a rejected getRelicView (e.g. relics.json missing
    // from a packaged install) used to leave the view on "Loading relics…".
    Object.defineProperty(window, "api", {
      configurable: true,
      value: {
        getRelicView: async (): Promise<RelicView> => {
          throw new Error("relics.json not found");
        },
        onInventoryStatus: () => () => undefined,
      },
    });
    const { result } = renderHook(() => useRelics());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.view).toBeNull();
    expect(result.current.error).toBe("relics.json not found");
  });

  it("results arriving after unmount are discarded", async () => {
    let resolveView: (v: RelicView) => void = () => undefined;
    Object.defineProperty(window, "api", {
      configurable: true,
      value: {
        getRelicView: () =>
          new Promise<RelicView>((r) => {
            resolveView = r;
          }),
        onInventoryStatus: () => () => undefined,
      },
    });
    const { result, unmount } = renderHook(() => useRelics());
    unmount();
    resolveView({ ...VIEW, totalTables: 7 });
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.loading).toBe(true); // state never updated post-unmount
  });
});
