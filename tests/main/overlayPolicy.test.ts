import { describe, expect, it } from "vitest";
import {
  DEFAULT_OVERLAY_FILTER,
  OVERLAY_FILTER_CHOICES,
  sanitizeOverlayFilter,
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
