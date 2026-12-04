// db:build support (M6.8): derive resources/crafting-usage.json — the
// offline fallback for the "weapon used as crafting ingredient" warnings.
// Edges come straight from @wfcd/items component lists (verified 1:1 with
// the WARFRAME Wiki guide page, including the Bolto x2 multiplicity), so no
// network access is needed here. The tested derivation lives in
// main/crafting/usage.ts (deriveCraftingEdges).

import { readFileSync } from "node:fs";
import path from "node:path";
import type { BundledCraftingUsage } from "../main/crafting/types";
import { deriveCraftingEdges, type WfcdUsageRow } from "../main/crafting/usage";
import { WEAPON_WFCD_FILES } from "./item-db-source";

const ROOT = process.cwd();
const WFCD_DIR = "node_modules/@wfcd/items";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readJson(p: string): any {
  return JSON.parse(readFileSync(path.join(ROOT, p), "utf8"));
}

function asRows(x: unknown): WfcdUsageRow[] {
  if (Array.isArray(x)) return x as WfcdUsageRow[];
  return Object.values((x ?? {}) as Record<string, WfcdUsageRow>);
}

export function buildCraftingUsage(): BundledCraftingUsage {
  const rows = WEAPON_WFCD_FILES.flatMap((f) =>
    asRows(readJson(`${WFCD_DIR}/data/json/${f}.json`)),
  );
  return {
    schema: 1,
    builtAt: new Date().toISOString(),
    source: `@wfcd/items@${readJson(`${WFCD_DIR}/package.json`).version}`,
    edges: deriveCraftingEdges(rows),
  };
}
