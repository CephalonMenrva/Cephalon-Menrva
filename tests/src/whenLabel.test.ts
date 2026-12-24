import { describe, expect, it } from "vitest";
import { whenLabel } from "../../src/app/whenLabel";

describe("whenLabel", () => {
  it("formats an ISO timestamp with the locale date", () => {
    // Compared against toLocaleDateString() itself so CI locale drift
    // cannot break the assertion (the component uses the same call).
    const iso = "2026-12-02T00:00:00Z";
    expect(whenLabel(iso)).toBe(new Date(iso).toLocaleDateString());
  });

  it("returns null for missing or invalid stamps", () => {
    expect(whenLabel(null)).toBeNull();
    expect(whenLabel(undefined)).toBeNull();
    expect(whenLabel("")).toBeNull();
    expect(whenLabel("not a date")).toBeNull();
  });
});
