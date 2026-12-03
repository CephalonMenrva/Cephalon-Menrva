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

  const wfcdFile: Record<ItemCategory, string> = {
    warframe: "Warframes",
    primary: "Primary",
    secondary: "Secondary",
    melee: "Melee",
  };
  const wfcd: Partial<Record<ItemCategory, WfcdRow[]>> = {};
  for (const [category, file] of Object.entries(wfcdFile) as [ItemCategory, string][]) {
    wfcd[category] = asRows(readJson(`${WFCD_DIR}/data/json/${file}.json`));
  }

  return mergeItemDb({ wfcd, pep });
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
    schema: 1,
    builtAt: new Date().toISOString(),
    sources: {
      pep: readJson(`${PEP_DIR}/package.json`).version,
      drops: "drops.warframestat.us",
    },
    tables: buildRelicTables(pepRelics, dropRows),
  };
}
