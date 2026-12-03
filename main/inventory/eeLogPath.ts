// EE.log discovery for the login watcher (SPEC M6.2). Deliberately lighter
// than WFHelper's full Steam/Heroic/Lutris prefix sweep: standard install
// locations only, plus a WFC_EE_LOG override for custom installs and tests.

import os from "node:os";
import path from "node:path";

/** Warframe's Steam app id names the Proton compatdata folder. */
export const WARFRAME_STEAM_APP_ID = "230410";

export interface EePathEnv {
  WFC_EE_LOG?: string;
  LOCALAPPDATA?: string;
}

/** Testable core: platform, env and home all come from arguments. */
export function resolveEeLogPathFrom(
  env: EePathEnv,
  platform: string,
  home: string,
): string | null {
  const override = env.WFC_EE_LOG?.trim();
  if (override) return override;
  if (platform === "win32") {
    return env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, "Warframe", "EE.log") : null;
  }
  if (platform === "linux") {
    // Steam Proton default prefix (the prefix user is "steamuser"). Other
    // launchers on Linux: point WFC_EE_LOG at the EE.log in their Wine prefix.
    return path.join(
      home,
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
    );
  }
  return null;
}

/* v8 ignore start */ // reads the real environment (syscall boundary)
export function resolveEeLogPath(): string | null {
  return resolveEeLogPathFrom(
    { WFC_EE_LOG: process.env.WFC_EE_LOG, LOCALAPPDATA: process.env.LOCALAPPDATA },
    process.platform,
    os.homedir(),
  );
}
/* v8 ignore stop */
