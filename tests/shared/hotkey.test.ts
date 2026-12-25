import { describe, expect, it } from "vitest";
import {
  DEFAULT_OVERLAY_HOTKEY,
  describeHotkey,
  formatHotkey,
  isKeyToken,
  isModifierToken,
  isValidHotkey,
  parseHotkey,
} from "../../shared/hotkey";

describe("parseHotkey", () => {
  it("accepts the default and canonicalizes modifier order", () => {
    expect(parseHotkey("CommandOrControl+Alt+Space")).toEqual({
      mods: ["CommandOrControl", "Alt"],
      key: "Space",
    });
    // Same combo, scrambled input order: identical canonical result.
    expect(parseHotkey("Space+Alt+CommandOrControl")).toEqual(parseHotkey(DEFAULT_OVERLAY_HOTKEY));
  });

  it("accepts letters (any case), digits, F-keys and the named keys", () => {
    expect(parseHotkey("CommandOrControl+K")).toEqual({ mods: ["CommandOrControl"], key: "k" });
    expect(parseHotkey("Alt+CommandOrControl+Super+Shift+7")).toEqual({
      mods: ["CommandOrControl", "Alt", "Shift", "Super"],
      key: "7",
    });
    expect(parseHotkey("CommandOrControl+F12")?.key).toBe("F12");
    for (const key of [
      "Space",
      "Enter",
      "Up",
      "Down",
      "Left",
      "Right",
      "Home",
      "End",
      "PageUp",
      "PageDown",
    ]) {
      expect(parseHotkey(`Alt+${key}`)?.key).toBe(key);
    }
  });

  it("rejects combos without a real modifier (Shift-only fires while typing)", () => {
    expect(parseHotkey("Shift+Space")).toBeNull();
    expect(parseHotkey("Shift+CommandOrControl")).toBeNull(); // modifier-only: no key
  });

  it("rejects modifier-only, empty, duplicate, unknown and two-key combos", () => {
    for (const bad of [
      "",
      "+",
      "CommandOrControl+",
      "CommandOrControl++Shift",
      "Control+Alt", // modifier-only (and "Control" is not a token)
      "Shift+Shift+Space", // duplicate modifier
      "CommandOrControl+Foo", // unknown key
      "CommandOrControl+F13", // beyond F12
      "Space+Enter+CommandOrControl", // two keys
      "CommandOrControl", // no "+" at all
    ]) {
      expect(parseHotkey(bad), bad).toBeNull();
    }
  });
});

describe("isValidHotkey / token helpers", () => {
  it("only accepts strings parseHotkey accepts", () => {
    expect(isValidHotkey(DEFAULT_OVERLAY_HOTKEY)).toBe(true);
    expect(isValidHotkey("CommandOrControl+Shift+K")).toBe(true);
    expect(isValidHotkey("Shift+Space")).toBe(false);
    for (const junk of [7, null, undefined, {}, [], true]) {
      expect(isValidHotkey(junk)).toBe(false);
    }
  });

  it("classifies modifier and key tokens", () => {
    expect(isModifierToken("CommandOrControl")).toBe(true);
    expect(isModifierToken("Super")).toBe(true);
    expect(isModifierToken("Ctrl")).toBe(false); // display label, not a token
    expect(isKeyToken("Space")).toBe(true);
    expect(isKeyToken("k")).toBe(true);
    expect(isKeyToken("F9")).toBe(true);
    expect(isKeyToken(";")).toBe(false);
    expect(isKeyToken("Tab")).toBe(false);
  });
});

describe("formatHotkey", () => {
  it("joins in canonical modifier order", () => {
    expect(formatHotkey(["Super", "Shift", "Alt", "CommandOrControl"], "k")).toBe(
      "CommandOrControl+Alt+Shift+Super+k",
    );
    expect(formatHotkey([], "Space")).toBe("Space");
  });
});

describe("describeHotkey", () => {
  it("renders the friendly label", () => {
    expect(describeHotkey(DEFAULT_OVERLAY_HOTKEY)).toBe("Ctrl+Alt+Space");
    expect(describeHotkey("CommandOrControl+Shift+K")).toBe("Ctrl+Shift+K");
    expect(describeHotkey("Super+Alt+Space")).toBe("Alt+Win+Space");
  });

  it("shows unparseable input as-is rather than dropping it", () => {
    expect(describeHotkey("garbage")).toBe("garbage");
  });
});
