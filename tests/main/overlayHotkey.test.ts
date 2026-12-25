import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../main/log", () => ({
  logInfo: () => undefined,
  logError: () => undefined,
}));

import { createHotkeyManager, type ShortcutDriver } from "../../main/overlay/hotkey";

/** In-memory stand-in for electron's globalShortcut. */
interface FakeDriver extends ShortcutDriver {
  registered: Map<string, () => void>;
  unregistered: string[];
  /** Combos the "OS" reports as already taken. */
  taken: Set<string>;
}

function makeDriver(): FakeDriver {
  const registered = new Map<string, () => void>();
  const unregistered: string[] = [];
  const taken = new Set<string>();
  return {
    registered,
    unregistered,
    taken,
    register: (accel, handler) => {
      if (taken.has(accel)) return false;
      registered.set(accel, handler);
      return true;
    },
    unregister: (accel) => {
      unregistered.push(accel);
      return registered.delete(accel);
    },
  };
}

describe("overlay hotkey manager", () => {
  let driver: FakeDriver;
  let onToggle: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    driver = makeDriver();
    onToggle = vi.fn();
  });

  const manager = () => createHotkeyManager({ shortcut: driver, onToggle });

  it("rejects combos that are not valid hotkeys", () => {
    const mgr = manager();
    expect(mgr.set("Shift+Space")).toEqual({ ok: false, reason: "invalid" });
    expect(mgr.set("")).toEqual({ ok: false, reason: "invalid" });
    expect(mgr.set("nonsense")).toEqual({ ok: false, reason: "invalid" });
    expect(driver.registered.size).toBe(0);
    expect(mgr.current()).toBeNull();
  });

  it("registers the first combo and routes presses to onToggle", () => {
    const mgr = manager();
    expect(mgr.set("CommandOrControl+Alt+Space")).toEqual({
      ok: true,
      hotkey: "CommandOrControl+Alt+Space",
    });
    expect(mgr.current()).toBe("CommandOrControl+Alt+Space");
    const handler = driver.registered.get("CommandOrControl+Alt+Space");
    expect(handler).toBeTypeOf("function");
    handler?.();
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("canonicalizes the stored accelerator (order + letter case)", () => {
    const mgr = manager();
    expect(mgr.set("Space+Alt+CommandOrControl")).toEqual({
      ok: true,
      hotkey: "CommandOrControl+Alt+Space",
    });
    expect(mgr.set("CommandOrControl+K")).toEqual({ ok: true, hotkey: "CommandOrControl+k" });
    expect(mgr.current()).toBe("CommandOrControl+k");
  });

  it("setting the same combo again does not re-register", () => {
    const mgr = manager();
    mgr.set("CommandOrControl+Alt+Space");
    const register = vi.fn(driver.register);
    driver.register = register;
    expect(mgr.set("CommandOrControl+Alt+Space")).toEqual({
      ok: true,
      hotkey: "CommandOrControl+Alt+Space",
    });
    expect(register).not.toHaveBeenCalled();
  });

  it("a taken combo is rejected and leaves the current one live", () => {
    const mgr = manager();
    mgr.set("CommandOrControl+Alt+Space");
    driver.taken.add("CommandOrControl+Alt+k");
    expect(mgr.set("CommandOrControl+Alt+K")).toEqual({ ok: false, reason: "taken" });
    expect(mgr.current()).toBe("CommandOrControl+Alt+Space");
    expect(driver.registered.has("CommandOrControl+Alt+Space")).toBe(true);
    expect(driver.registered.has("CommandOrControl+Alt+k")).toBe(false);
    expect(driver.unregistered).toEqual([]);
  });

  it("switching combos unregisters the previous one only after success", () => {
    const mgr = manager();
    mgr.set("CommandOrControl+Alt+Space");
    expect(mgr.set("CommandOrControl+Alt+K")).toEqual({
      ok: true,
      hotkey: "CommandOrControl+Alt+k",
    });
    expect(driver.registered.has("CommandOrControl+Alt+k")).toBe(true);
    expect(driver.registered.has("CommandOrControl+Alt+Space")).toBe(false);
    expect(driver.unregistered).toEqual(["CommandOrControl+Alt+Space"]);
    expect(mgr.current()).toBe("CommandOrControl+Alt+k");
  });
});
