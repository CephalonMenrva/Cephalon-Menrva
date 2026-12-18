// Smoke-tests the *packaged* build (SPEC §9 M5.3): launches the artifact with
// WFC_SMOKE=1 and requires the shell-mounted + relic-loaded markers and a
// clean exit. The relic marker guards the separately-packaged relics.json —
// a packaging slip used to ship a Relics view stuck on "Loading relics…".
// Run after `npm run dist` (or dist:win / dist:linux).

import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { clearTimeout, setTimeout } from "node:timers";

function findArtifact() {
  if (process.platform === "win32") {
    const dir = path.join("release", "win-unpacked");
    if (!existsSync(dir)) return null;
    // The exe is named after productName ("Cephalon Menrva.exe"); match
    // case-insensitively so a future rename cannot silently break the smoke.
    const exes = readdirSync(dir).filter((f) => f.endsWith(".exe"));
    const exe = exes.find((f) => /menrva/i.test(f)) ?? exes[0];
    return exe ? path.join(dir, exe) : null;
  }
  if (process.platform === "linux") {
    const dir = path.join("release");
    if (!existsSync(dir)) return null;
    const img = readdirSync(dir).find((f) => f.endsWith(".AppImage"));
    return img ? path.join(dir, img) : null;
  }
  return null;
}

const artifact = findArtifact();
if (!artifact || !existsSync(artifact)) {
  console.error(`[packaged-smoke] artifact not found: ${artifact} (run npm run dist first)`);
  process.exit(1);
}

const args = process.platform === "linux" ? ["--appimage-extract-and-run"] : [];
const child = spawn(artifact, args, {
  env: { ...process.env, WFC_SMOKE: "1", APPIMAGE_EXTRACT_AND_RUN: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});

let out = "";
let killed = false;
let shellOk = false;
let relicsOk = false;
const RELIC_MARKER = /relics loaded: \d+ tables/;
child.stdout.on("data", (d) => {
  out += String(d);
  shellOk = out.includes("shell mounted: true");
  relicsOk = RELIC_MARKER.test(out);
  // Backstop kill once both markers are in: in smoke mode the app quits
  // itself 500ms after the shell mounts, so this rarely fires first.
  if (shellOk && relicsOk && !killed) {
    killed = true;
    child.kill();
  }
});
child.stderr.on("data", (d) => process.stderr.write(d));

const timeout = setTimeout(() => {
  if (!killed) {
    killed = true;
    child.kill();
    console.error("[packaged-smoke] timeout waiting for smoke marker");
    process.exit(1);
  }
}, 120_000);

child.on("close", () => {
  clearTimeout(timeout);
  if (shellOk && relicsOk) {
    console.log("[packaged-smoke] OK:", artifact);
    process.exit(0);
  }
  console.error(
    "[packaged-smoke] FAIL:",
    artifact,
    `(shell mounted: ${shellOk}, relics loaded: ${relicsOk})`,
    "\noutput:",
    out,
  );
  process.exit(1);
});
