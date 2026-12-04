import { describe, expect, it, vi } from "vitest";

// The service module imports electron for the glue; only the pure
// iconProtocolResponse export is exercised here (same mock idiom as the
// other main/*Service tests).
vi.mock("electron", () => ({
  app: { getPath: () => "/tmp/wfc-test" },
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: { handle: () => undefined },
  protocol: { handle: () => undefined, registerSchemesAsPrivileged: () => undefined },
}));

import { iconProtocolResponse } from "../../main/icons/service";
import type { IconResult } from "../../main/icons/iconCache";

const ok: IconResult = { kind: "ok", data: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) };

describe("iconProtocolResponse", () => {
  it("malformed URLs are rejected without consulting the resolver", async () => {
    const resolve = vi.fn();
    const res = await iconProtocolResponse("bogus", resolve);
    expect(res.status).toBe(400);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("cache/CDN misses become 404s", async () => {
    const res = await iconProtocolResponse(
      "wfc-icon://static/Ash.png",
      async () => ({ kind: "error", message: "offline" }) as IconResult,
    );
    expect(res.status).toBe(404);
  });

  it("hits serve png bytes with cache headers", async () => {
    const res = await iconProtocolResponse("wfc-icon://static/Ash.png", async () => ok);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(ok.data);
  });
});
