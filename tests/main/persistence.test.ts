import { describe, expect, it } from "vitest";
import { loadJson, saveJsonAtomic, type PersistenceFs } from "../../main/persistence";

function fakeFs(files: Record<string, string>): PersistenceFs & { files: Record<string, string> } {
  return {
    files,
    write: async (p, data) => {
      files[p] = data;
    },
    rename: async (from, to) => {
      if (!(from in files)) throw new Error("ENOENT");
      files[to] = files[from];
      delete files[from];
    },
    read: async (p) => {
      if (!(p in files)) throw new Error("ENOENT");
      return files[p];
    },
  };
}

const deps = (fs: PersistenceFs) => ({ fs, now: () => new Date(1700000000000) });

describe("saveJsonAtomic", () => {
  it("writes tmp then renames into place", async () => {
    const fs = fakeFs({});
    await saveJsonAtomic(deps(fs), "a.json", { x: 1 });
    expect(fs.files["a.json"]).toBe('{"x":1}');
    expect(fs.files["a.json.tmp"]).toBeUndefined();
  });

  it("propagates write failures", async () => {
    const fs: PersistenceFs = {
      write: async () => {
        throw new Error("EACCES");
      },
      rename: async () => undefined,
      read: async () => "",
    };
    await expect(saveJsonAtomic(deps(fs), "a.json", 1)).rejects.toThrow("EACCES");
  });
});

describe("loadJson", () => {
  it("parses stored JSON", async () => {
    const fs = fakeFs({ "a.json": '{"x":7}' });
    expect(await loadJson(deps(fs), "a.json")).toEqual({ data: { x: 7 } });
  });

  it("missing file -> null, untouched", async () => {
    const fs = fakeFs({});
    expect(await loadJson(deps(fs), "a.json")).toEqual({ data: null });
  });

  it("corrupt file -> quarantined with timestamp, then null", async () => {
    const fs = fakeFs({ "a.json": "{oops" });
    const res = await loadJson(deps(fs), "a.json");
    expect(res.data).toBeNull();
    expect(res.quarantinedTo).toBe("a.json.corrupt-1700000000000");
    expect(fs.files["a.json"]).toBeUndefined();
    expect(fs.files["a.json.corrupt-1700000000000"]).toBe("{oops");
  });

  it("quarantine rename failure still returns null (never crashes)", async () => {
    const fs: PersistenceFs = {
      write: async () => undefined,
      rename: async () => {
        throw new Error("EPERM");
      },
      read: async () => "{oops",
    };
    expect(await loadJson(deps(fs), "a.json")).toEqual({ data: null });
  });
});
