import { describe, expect, it } from "vitest";
import {
  DEFAULT_REFRESH_MINUTES,
  REFRESH_CHOICES,
  refreshIntervalMs,
  sanitizeRefreshMinutes,
} from "../../main/util/refreshPolicy";

describe("sanitizeRefreshMinutes", () => {
  it("accepts every picker choice", () => {
    for (const minutes of REFRESH_CHOICES) {
      expect(sanitizeRefreshMinutes(minutes)).toBe(minutes);
    }
    expect(sanitizeRefreshMinutes("off")).toBe("off");
  });

  it("rejects invalid stored values and falls back to the default", () => {
    const bad: unknown[] = [
      null,
      undefined,
      "nope",
      "10",
      "",
      0,
      -5,
      1, // below the 5-minute floor and not a valid choice
      7, // not a picker choice
      NaN,
      {},
      [],
      true,
    ];
    for (const value of bad) {
      expect(sanitizeRefreshMinutes(value)).toBe(DEFAULT_REFRESH_MINUTES);
    }
  });
});

describe("refreshIntervalMs", () => {
  it("returns null when auto-refresh is off", () => {
    expect(refreshIntervalMs("off")).toBeNull();
  });

  it("converts minutes to ms", () => {
    expect(refreshIntervalMs(10)).toBe(600_000);
    expect(refreshIntervalMs(5)).toBe(300_000);
    expect(refreshIntervalMs(60)).toBe(3_600_000);
  });
});
