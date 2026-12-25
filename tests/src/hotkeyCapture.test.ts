import { describe, expect, it } from "vitest";
import { buildHotkey, type KeyboardEventLike } from "../../src/app/hotkeyCapture";

const ev = (over: Partial<KeyboardEventLike>): KeyboardEventLike => ({
  key: "a",
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...over,
});

describe("buildHotkey (Settings recorder capture)", () => {
  it("maps modifier flags + letters to a canonical accelerator", () => {
    expect(buildHotkey(ev({ key: "k", ctrlKey: true, altKey: true }))).toBe(
      "CommandOrControl+Alt+k",
    );
    // Shifted letters arrive uppercase; the token normalizes to lowercase.
    expect(buildHotkey(ev({ key: "K", ctrlKey: true, shiftKey: true }))).toBe(
      "CommandOrControl+Shift+k",
    );
    expect(buildHotkey(ev({ key: "t", metaKey: true }))).toBe("Super+t");
  });

  it("maps the named keys to their accelerator tokens", () => {
    expect(buildHotkey(ev({ key: " ", ctrlKey: true, altKey: true }))).toBe(
      "CommandOrControl+Alt+Space",
    );
    expect(buildHotkey(ev({ key: "Enter", altKey: true }))).toBe("Alt+Enter");
    for (const [key, token] of [
      ["ArrowUp", "Up"],
      ["ArrowDown", "Down"],
      ["ArrowLeft", "Left"],
      ["ArrowRight", "Right"],
      ["Home", "Home"],
      ["End", "End"],
      ["PageUp", "PageUp"],
      ["PageDown", "PageDown"],
    ] as const) {
      expect(buildHotkey(ev({ key, altKey: true })), key).toBe(`Alt+${token}`);
    }
  });

  it("accepts digits and F1-F12", () => {
    expect(buildHotkey(ev({ key: "5", ctrlKey: true }))).toBe("CommandOrControl+5");
    expect(buildHotkey(ev({ key: "F5", altKey: true }))).toBe("Alt+F5");
    expect(buildHotkey(ev({ key: "F12", altKey: true }))).toBe("Alt+F12");
  });

  it("returns null for bare modifiers and unsupported keys", () => {
    // Modifier-only presses report their own name as key ("Control", ...).
    expect(buildHotkey(ev({ key: "Control", ctrlKey: true }))).toBeNull();
    expect(buildHotkey(ev({ key: "Alt", altKey: true }))).toBeNull();
    expect(buildHotkey(ev({ key: "Shift", shiftKey: true }))).toBeNull();
    expect(buildHotkey(ev({ key: "Meta", metaKey: true }))).toBeNull();
    // Escape is the recorder's cancel key; Tab/; are outside the supported set.
    expect(buildHotkey(ev({ key: "Escape" }))).toBeNull();
    expect(buildHotkey(ev({ key: "Tab", ctrlKey: true }))).toBeNull();
    expect(buildHotkey(ev({ key: ";", ctrlKey: true }))).toBeNull();
    expect(buildHotkey(ev({ key: "F13", altKey: true }))).toBeNull();
  });

  it("returns the bare key when no modifier was held (validity checked by the caller)", () => {
    expect(buildHotkey(ev({ key: "k" }))).toBe("k");
  });
});
