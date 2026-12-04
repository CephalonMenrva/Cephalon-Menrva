// main/update/updateModel.ts — auto-update fold (M6.4a), pure.

import { describe, expect, it } from "vitest";
import { applyUpdaterEvent, normalizeReleaseNotes } from "../../main/update/updateModel";
import type { UpdateStatus } from "../../shared/api";

describe("normalizeReleaseNotes", () => {
  it("passes plain strings through", () => {
    expect(normalizeReleaseNotes("bug fixes")).toBe("bug fixes");
  });

  it("joins electron-updater's note arrays", () => {
    expect(
      normalizeReleaseNotes([
        { version: "0.2.0", note: "grid UI" },
        { version: "0.1.9", note: "fixes" },
      ]),
    ).toBe("grid UI\nfixes");
  });

  it("drops malformed entries / arrays and non-string junk", () => {
    expect(normalizeReleaseNotes([{ oops: true }, 3])).toBeNull();
    expect(normalizeReleaseNotes([])).toBeNull();
    expect(normalizeReleaseNotes(null)).toBeNull();
    expect(normalizeReleaseNotes(7)).toBeNull();
  });
});

describe("applyUpdaterEvent", () => {
  it("idle -> checking -> not-available", () => {
    let s: UpdateStatus = { kind: "idle" };
    s = applyUpdaterEvent(s, { type: "checking" });
    expect(s).toEqual({ kind: "checking" });
    s = applyUpdaterEvent(s, { type: "not-available", version: "0.1.0" });
    expect(s).toEqual({ kind: "not-available", current: "0.1.0" });
  });

  it("available carries version + normalized notes", () => {
    const s = applyUpdaterEvent(
      { kind: "checking" },
      {
        type: "available",
        version: "0.2.0",
        releaseNotes: [{ version: "0.2.0", note: "new grid" }],
      },
    );
    expect(s).toEqual({ kind: "available", version: "0.2.0", releaseNotes: "new grid" });
  });

  it("progress keeps the known version and clamps the percent", () => {
    const avail: UpdateStatus = { kind: "available", version: "0.2.0", releaseNotes: null };
    expect(applyUpdaterEvent(avail, { type: "download-progress", percent: 42.7 })).toEqual({
      kind: "downloading",
      version: "0.2.0",
      percent: 43,
    });
    // already downloading: version survives, out-of-range values clamp
    const mid: UpdateStatus = { kind: "downloading", version: "0.2.0", percent: 43 };
    expect(applyUpdaterEvent(mid, { type: "download-progress", percent: -5 })).toEqual({
      kind: "downloading",
      version: "0.2.0",
      percent: 0,
    });
    expect(applyUpdaterEvent(mid, { type: "download-progress", percent: 120 })).toEqual({
      kind: "downloading",
      version: "0.2.0",
      percent: 100,
    });
  });

  it("progress without a known download target is ignored", () => {
    const s: UpdateStatus = { kind: "idle" };
    expect(applyUpdaterEvent(s, { type: "download-progress", percent: 10 })).toBe(s);
  });

  it("downloaded -> terminal state with version", () => {
    expect(
      applyUpdaterEvent(
        { kind: "downloading", version: "0.2.0", percent: 100 },
        {
          type: "update-downloaded",
          version: "0.2.0",
        },
      ),
    ).toEqual({ kind: "downloaded", version: "0.2.0" });
  });

  it("error from any state, and a later check resets", () => {
    const e = applyUpdaterEvent(
      { kind: "available", version: "0.2.0", releaseNotes: null },
      {
        type: "error",
        message: "404 latest.yml",
      },
    );
    expect(e).toEqual({ kind: "error", message: "404 latest.yml" });
    expect(applyUpdaterEvent(e, { type: "checking" })).toEqual({ kind: "checking" });
  });
});
