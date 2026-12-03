import { describe, expect, it } from "vitest";
import { IPC, RENDERER_CHANNELS } from "../../shared/ipcChannels";

describe("IPC channel registry", () => {
  it("has no duplicate channel names", () => {
    const values = Object.values(IPC);
    expect(new Set(values).size).toBe(values.length);
  });

  it("uses group:action naming", () => {
    for (const value of Object.values(IPC)) {
      expect(value).toMatch(/^[a-z][a-z-]*(:[a-z][a-z-]*)+$/);
    }
  });

  it("renderer allow-list covers exactly the registry", () => {
    expect(new Set(RENDERER_CHANNELS).size).toBe(Object.keys(IPC).length);
    for (const value of Object.values(IPC)) {
      expect(RENDERER_CHANNELS).toContain(value);
    }
  });
});
