// inventory:capture — save DE's live inventory.php response as a test fixture
// (tests/fixtures/inventory/inventory-live-response.json). Run with the game
// open and logged in: it walks game memory for the authz string exactly like
// the app's refresh chain, fetches the payload through the production
// fetchInventoryJson, proves the parser accepts the live shape, then stores
// the raw body verbatim. Pass --wait to poll for the game process AND the
// post-login authz string instead of failing when either is not there yet.

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fetchInventoryJson } from "../main/inventory/fetchService";
import { normalizeInventory, parseInventoryJson } from "../main/inventory/normalize";
import { pickAuthz } from "../main/scan/extract";
import { loadBackend } from "../main/scan";
import { BUILTIN_PROFILE, processNamesFor } from "../main/scan/profile";

const OUT_PATH = path.join(
  process.cwd(),
  "tests",
  "fixtures",
  "inventory",
  "inventory-live-response.json",
);
const WAIT_MS = 15 * 60_000;
const POLL_MS = 5_000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Poll until the game process exposes an authz string (login done). */
async function waitForAuthz(
  backend: NonNullable<ReturnType<typeof loadBackend>>,
  names: string[],
  wait: boolean,
): Promise<{ pid: number; authz: string }> {
  const deadline = Date.now() + WAIT_MS;
  let announced = false;
  for (;;) {
    const proc = backend.findProcess(names);
    if (proc !== null) {
      const authz = await pickAuthz(backend.regions(proc.pid), BUILTIN_PROFILE);
      if (authz !== null) return { pid: proc.pid, authz };
      if (!announced) {
        console.log(`game process found (pid ${proc.pid}) — no auth string yet (logged in yet?)`);
        announced = true;
      }
    } else if (!announced && !wait) {
      throw new Error(
        "Warframe is not running — launch the game, log in, then re-run (or pass --wait)",
      );
    }
    if (!wait || Date.now() >= deadline) {
      throw new Error(
        proc === null
          ? "Warframe is not running — launch the game, log in, then re-run (or pass --wait)"
          : "timed out: no auth string in game memory (finish logging in, then re-run)",
      );
    }
    await sleep(POLL_MS);
  }
}

async function main(): Promise<void> {
  const wait = process.argv.includes("--wait");
  const backend = loadBackend();
  if (!backend) throw new Error("memory scan backend is not available on this platform");
  const names = processNamesFor(process.platform, BUILTIN_PROFILE);
  if (wait) console.log("waiting for a logged-in Warframe process (up to 15 minutes)...");

  const { pid, authz } = await waitForAuthz(backend, names, wait);
  console.log(`game process found: pid ${pid}`);
  const accountId = new URLSearchParams(authz.slice(1)).get("accountId") ?? "";
  console.log(`authz extracted: accountId ${accountId.slice(0, 6)}… (masked)`);

  let hitHost = "";
  const text = await fetchInventoryJson(authz, async (url) => {
    const res = await fetch(url);
    if (res.ok) hitHost = new URL(url).host;
    return { ok: res.ok, status: res.status, text: () => res.text() };
  });
  console.log(`inventory.php answered ${hitHost}: ${text.length} bytes`);

  // Prove the production chain accepts the live shape before enshrining it.
  const raw = parseInventoryJson(text);
  const categories = Object.entries(raw).filter(([, value]) => Array.isArray(value));
  const inv = normalizeInventory(raw, {
    fetchedAt: new Date().toISOString(),
    accountId,
    rawPath: "capture",
  });
  let mastered = 0;
  for (const entry of inv.entries.values()) if (entry.mastered) mastered++;
  console.log(
    `parse OK: ${categories.length} category array(s) ` +
      `(${categories.map(([k, v]) => `${k}=${(v as unknown[]).length}`).join(", ")}), ` +
      `${inv.entries.size} entries, ${mastered} mastered`,
  );

  await writeFile(OUT_PATH, text, "utf8");
  console.log(`saved fixture: ${path.relative(process.cwd(), OUT_PATH)}`);
}

main().catch((err) => {
  console.error("inventory:capture failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
