// Shared by db:build and db:report — reads the two installed data packages
// (their export maps block subpath imports, so files are read directly) and
// runs the tested merge from main/data/itemDb/merge.ts.

import { readFileSync } from "node:fs";
import path from "node:path";
import { mergeItemDb, type PepRow, type WfcdRow } from "../main/data/itemDb/merge";
import type { ItemCategory, ItemDb, ItemDbEntry } from "../main/data/itemDb/types";
import type { DropRow } from "../main/data/dropData";
import { buildRelicTables, type PepRelicEntry, type RelicDb } from "../main/data/relicData";

const ROOT = process.cwd();
const PEP_DIR = "node_modules/warframe-public-export-plus";
const WFCD_DIR = "node_modules/@wfcd/items";

/** Every WFCD file that carries weapon rows (the crafting-usage build
 *  derives ingredient edges across all of them, categories merged). */
export const WEAPON_WFCD_FILES = [
  "Primary",
  "Secondary",
  "Melee",
  "Archwing",
  "Arch-Gun",
  "Arch-Melee",
  "SentinelWeapons",
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readJson(p: string): any {
  return JSON.parse(readFileSync(path.join(ROOT, p), "utf8"));
}

function asRows(x: unknown): WfcdRow[] {
  if (Array.isArray(x)) return x as WfcdRow[];
  return Object.values((x ?? {}) as Record<string, WfcdRow>);
}

export function buildItemDbEntries(): ItemDbEntry[] {
  const pep: Record<string, PepRow> = {};
  for (const f of ["ExportWarframes.json", "ExportWeapons.json"]) {
    Object.assign(pep, readJson(`${PEP_DIR}/${f}`));
  }
  // P2: blueprint craft requirements — ingredients per recipe + resource
  // icons (ExportRecipes/ExportResources are PEP exports too).
  const recipes = readJson(`${PEP_DIR}/ExportRecipes.json`) as Record<string, never>;
  const resources = readJson(`${PEP_DIR}/ExportResources.json`) as Record<string, never>;

  // WFCD file(s) per checklist category — several files merge into one
  // category (Archwing = suits + arch-guns + arch-melee). "modular" and
  // "railjack" have no masterable rows in the current data packages, so
  // they stay empty today and fill automatically if upstream ever marks
  // items masterable.
  const wfcdFiles: Record<ItemCategory, string[]> = {
    warframe: ["Warframes"],
    primary: ["Primary"],
    secondary: ["Secondary"],
    melee: ["Melee"],
    archwing: ["Archwing", "Arch-Gun", "Arch-Melee"],
    companion: ["SentinelWeapons"],
    modular: [],
    railjack: [],
  };
  const wfcd: Partial<Record<ItemCategory, WfcdRow[]>> = {};
  for (const [category, files] of Object.entries(wfcdFiles) as [ItemCategory, string[]][]) {
    wfcd[category] = files.flatMap((f) => asRows(readJson(`${WFCD_DIR}/data/json/${f}.json`)));
  }

  return mergeItemDb({ wfcd, pep, recipes, resources });
}

export function buildItemDb(): ItemDb {
  return {
    schema: 1,
    builtAt: new Date().toISOString(),
    sources: {
      pep: readJson(`${PEP_DIR}/package.json`).version,
      wfcdItems: readJson(`${WFCD_DIR}/package.json`).version,
    },
    entries: buildItemDbEntries(),
  };
}

export function buildRelicDb(dropRows: DropRow[]): RelicDb {
  const pepRelics: Record<string, PepRelicEntry> = readJson(`${PEP_DIR}/ExportRelics.json`);
  return {
    schema: 2, // 2: per-refinement-state chances on each reward (relic odds math)
    builtAt: new Date().toISOString(),
    sources: {
      pep: readJson(`${PEP_DIR}/package.json`).version,
      drops: "drops.warframestat.us",
    },
    tables: buildRelicTables(pepRelics, dropRows),
  };
}
