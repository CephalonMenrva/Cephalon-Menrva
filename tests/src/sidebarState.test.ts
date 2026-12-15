/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SIDEBAR_ORDER } from "../../shared/views";
import {
  clampWidth,
  loadSidebarState,
  mergeSidebarOrder,
  saveSidebarState,
} from "../../src/app/sidebarState";

beforeEach(() => localStorage.clear());

describe("clampWidth", () => {
  it("clamps to the 180-420 band and rounds", () => {
    expect(clampWidth(50)).toBe(180);
    expect(clampWidth(9999)).toBe(420);
    expect(clampWidth(300.4)).toBe(300);
    expect(clampWidth(300.6)).toBe(301);
  });

  it("falls back to the default for non-finite values", () => {
    expect(clampWidth(Number.NaN)).toBe(300);
    expect(clampWidth(Number.POSITIVE_INFINITY)).toBe(300);
  });
});

describe("mergeSidebarOrder", () => {
  it("appends views missing from storage and drops unknown (and settings) ones", () => {
    expect(mergeSidebarOrder(["weapons", "bogus"])).toEqual([
      "weapons",
      "dashboard",
      "warframes",
      "parts",
      "relics",
      "excluded",
    ]);
    // stored orders from before the cog move may still carry "settings"
    expect(mergeSidebarOrder(["settings", "weapons"])).toEqual([
      "weapons",
      "dashboard",
      "warframes",
      "parts",
      "relics",
      "excluded",
    ]);
  });

  it("returns the canonical order for garbage input", () => {
    expect(mergeSidebarOrder(undefined)).toEqual([...DEFAULT_SIDEBAR_ORDER]);
    expect(mergeSidebarOrder("nope")).toEqual([...DEFAULT_SIDEBAR_ORDER]);
    expect(mergeSidebarOrder([1, null])).toEqual([...DEFAULT_SIDEBAR_ORDER]);
  });
});

describe("load/save round trip", () => {
  it("defaults on empty storage", () => {
    expect(loadSidebarState()).toEqual({
      width: 300,
      collapsed: false,
      order: [...DEFAULT_SIDEBAR_ORDER],
      weaponsOpen: true, // weapon categories start unfolded
    });
  });

  it("survives a restart", () => {
    saveSidebarState({
      width: 250,
      collapsed: true,
      order: ["settings", "dashboard", "warframes", "weapons"],
      weaponsOpen: false,
    });
    expect(loadSidebarState()).toEqual({
      width: 250,
      collapsed: true,
      // "parts", "relics" + "excluded" were added after this order was stored
      // -> appended on load; stored "settings" is dropped (cog lives outside
      // the list now)
      order: ["dashboard", "warframes", "weapons", "parts", "relics", "excluded"],
      weaponsOpen: false,
    });
  });

  it("recovers from corrupt JSON in storage", () => {
    localStorage.setItem("wf_sidebar_width", "{oops");
    expect(loadSidebarState().width).toBe(300);
  });
});
