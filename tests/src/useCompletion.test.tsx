/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { CompletionSummary } from "../../shared/api";
import { useCompletion } from "../../src/app/useCompletion";
import { ENTRIES, clearBridge, installBridge } from "./completionFixtures";

afterEach(clearBridge);

describe("useCompletion hook (M4.2)", () => {
  it("loads summary + entries; reload() refetches", async () => {
    installBridge(ENTRIES);
    const { result } = renderHook(() => useCompletion());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.summary?.total).toBe(5);
    expect(result.current.entries).toHaveLength(5);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.entries).toHaveLength(5);
  });

  it("no bridge -> empty state, toggles are no-ops", async () => {
    clearBridge();
    const { result } = renderHook(() => useCompletion());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.summary).toBeNull();
    await result.current.togglePin("/wf/ash");
    await result.current.toggleExclude("/wf/ash");
    expect(result.current.entries).toEqual([]);
  });

  it("pin/exclude go through the bridge and refetch the checklist", async () => {
    const bridge = installBridge(ENTRIES);
    const { result } = renderHook(() => useCompletion());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.togglePin("/wf/ash");
    });
    await waitFor(() =>
      expect(result.current.entries.find((e) => e.uniqueName === "/wf/ash")?.pinned).toBe(true),
    );
    await act(async () => {
      await result.current.toggleExclude("/wf/mag");
    });
    await waitFor(() => expect(bridge.calls).toEqual(["pin:/wf/ash", "exclude:/wf/mag"]));
    await waitFor(() =>
      expect(result.current.entries.some((e) => e.uniqueName === "/wf/mag")).toBe(false),
    );
  });

  it("results arriving after unmount are discarded", async () => {
    const bridge = installBridge(ENTRIES);
    let resolveSummary: (s: CompletionSummary) => void = () => undefined;
    bridge.api.getCompletionSummary = () =>
      new Promise((r) => {
        resolveSummary = r;
      });
    const { result, unmount } = renderHook(() => useCompletion());
    unmount();
    resolveSummary(bridge.summary);
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.loading).toBe(true); // state never updated post-unmount
  });
});
