/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useSettings } from "../../src/app/useSettings";
import { clearBridge, installBridge } from "./completionFixtures";

afterEach(clearBridge);

describe("useSettings", () => {
  it("returns the bridge settings once loaded", async () => {
    const bridge = installBridge();
    bridge.settings = { ...bridge.settings, gridRings: false };
    const { result } = renderHook(() => useSettings());
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current?.gridRings).toBe(false));
  });

  it("stays undefined without a bridge", () => {
    clearBridge();
    const { result } = renderHook(() => useSettings());
    expect(result.current).toBeUndefined();
  });
});
