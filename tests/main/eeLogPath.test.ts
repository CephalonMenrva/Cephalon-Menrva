import path from "node:path";
import { describe, expect, it } from "vitest";
import { WARFRAME_STEAM_APP_ID, resolveEeLogPathFrom } from "../../main/inventory/eeLogPath";

describe("EE.log path discovery (M6.2)", () => {
  it("WFC_EE_LOG override wins (and is trimmed)", () => {
    expect(resolveEeLogPathFrom({ WFC_EE_LOG: " D:/custom/EE.log " }, "win32", "/home/x")).toBe(
      "D:/custom/EE.log",
    );
    expect(
      resolveEeLogPathFrom(
        { WFC_EE_LOG: "  ", LOCALAPPDATA: "C:/Users/m/AppData/Local" },
        "win32",
        "/home/x",
      ),
    ).toBe(path.join("C:/Users/m/AppData/Local", "Warframe", "EE.log"));
  });

  it("win32 uses %LOCALAPPDATA%\\Warframe\\EE.log", () => {
    expect(
      resolveEeLogPathFrom({ LOCALAPPDATA: "C:/Users/m/AppData/Local" }, "win32", "C:/Users/m"),
    ).toBe(path.join("C:/Users/m/AppData/Local", "Warframe", "EE.log"));
  });

  it("win32 without LOCALAPPDATA -> null", () => {
    expect(resolveEeLogPathFrom({}, "win32", "C:/Users/m")).toBeNull();
  });

  it("linux uses the Steam Proton prefix for app 230410", () => {
    const p = resolveEeLogPathFrom({}, "linux", "/home/dev");
    expect(p).toBe(
      path.join(
        "/home/dev",
        ".local",
        "share",
        "Steam",
        "steamapps",
        "compatdata",
        WARFRAME_STEAM_APP_ID,
        "pfx",
        "drive_c",
        "users",
        "steamuser",
        "AppData",
        "Local",
        "Warframe",
        "EE.log",
      ),
    );
  });

  it("unsupported platform -> null", () => {
    expect(resolveEeLogPathFrom({}, "darwin", "/Users/m")).toBeNull();
  });
});
