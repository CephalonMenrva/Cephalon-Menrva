import { describe, expect, it } from "vitest";
import { DEFAULT_OVERLAY_HOTKEY } from "../../shared/hotkey";
import {
  DEFAULT_OVERLAY_ERA,
  DEFAULT_OVERLAY_FILTER,
  OVERLAY_ERAS,
  OVERLAY_FILTER_CHOICES,
  sanitizeOverlayEra,
  sanitizeOverlayFilter,
  sanitizeOverlayHotkey,
} from "../../main/util/overlayPolicy";

describe("sanitizeOverlayFilter", () => {
  it("passes every valid choice through", () => {
    for (const value of OVERLAY_FILTER_CHOICES) {
      expect(sanitizeOverlayFilter(value)).toBe(value);
    }
  });

  it("junk falls back to the default", () => {
    expect(DEFAULT_OVERLAY_FILTER).toBe("all");
    for (const value of ["starred", "", "ALL", 0, 1, null, undefined, {}, []]) {
      expect(sanitizeOverlayFilter(value)).toBe("all");
    }
  });
});

describe("sanitizeOverlayEra", () => {
  it("passes every valid era through", () => {
    for (const value of OVERLAY_ERAS) {
      expect(sanitizeOverlayEra(value)).toBe(value);
    }
  });

  it("junk falls back to auto", () => {
    expect(DEFAULT_OVERLAY_ERA).toBe("auto");
    for (const value of ["gold", "", "NEO", 0, null, undefined, {}, []]) {
      expect(sanitizeOverlayEra(value)).toBe("auto");
    }
  });
});

describe("sanitizeOverlayHotkey", () => {
  it("passes every valid combo through", () => {
    for (const value of [
      DEFAULT_OVERLAY_HOTKEY,
      "CommandOrControl+Shift+K",
      "Alt+Super+Space",
      "CommandOrControl+F5",
    ]) {
      expect(sanitizeOverlayHotkey(value)).toBe(value);
    }
  });

  it("junk falls back to the default (Ctrl+Alt+Space)", () => {
    expect(DEFAULT_OVERLAY_HOTKEY).toBe("CommandOrControl+Alt+Space");
    for (const value of ["Shift+Space", "", "Ctrl+Shift+Space", 0, null, undefined, {}, []]) {
      expect(sanitizeOverlayHotkey(value)).toBe(DEFAULT_OVERLAY_HOTKEY);
    }
  });
});
