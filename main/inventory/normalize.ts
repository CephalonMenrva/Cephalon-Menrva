// Raw inventory.php response -> NormalizedInventory (SPEC M3.1, TDD-first:
// this parser is the contract every acquisition path feeds). Pure functions
// over parsed JSON — 100% coverage mandate.
//
// Two raw shapes reach this parser:
//  - the senpai-era format ({ Inventory: [{ItemTypeId, ItemCount}],
//    ItemLevels: [{ItemTypeSA, Level}] }) used by legacy exports and the
//    M3.1 fixture;
//  - DE's current grouped format (category arrays — Suits, LongGuns, …,
//    rows of {ItemType, ItemCount, XP}) that inventory.php answers with
//    live, either bare or wrapped in an InventoryJson/payload/data envelope
//    (object or embedded JSON string). Both merge into the same map.

import type { InventoryEntry, NormalizedInventory } from "./types";

export const MASTERY_LEVEL = 30;
/** Mastery XP DE attributes per rank on a grouped-format row (approximate
 *  curve; only the >0 and >=30 boundaries drive checklist stages). Parity
 *  with WFHelper's XP_PER_RANK, cross-checked against the captured live
 *  payload: the linear mapping reproduces the account's PlayerLevel (MR 15)
 *  from item MP + intrinsics/missions/junctions, and the 180k mastered
 *  boundary sits safely between the capture's only sub-rank row (74,582 XP)
 *  and its lowest mastered row (285,375 XP). */
export const MASTERY_XP_PER_RANK = 6000;

export interface RawInventory {
  /** senpai-era count rows (legacy files). */
  Inventory?: Array<{
    ItemTypeId?: string;
    ItemType?: string;
    ItemCount?: number;
  }>;
  /** senpai-era mastery rows (legacy files). */
  ItemLevels?: Array<{
    ItemTypeSA?: string;
    ItemType?: string;
    Level?: number;
  }>;
  /** Current grouped format: category arrays keyed by ItemType. */
  [category: string]: unknown;
}

/** Grouped-format category arrays (the game's inventory payload categories). */
export const INVENTORY_CATEGORIES = [
  "Suits",
  "LongGuns",
  "Pistols",
  "Melee",
  "Sentinels",
  "SentinelWeapons",
  "SpaceSuits",
  "SpaceGuns",
  "SpaceMelee",
  "OperatorAmps",
  "MechSuits",
  "Hoverboards",
  "MoaPets",
  "KubrowPets",
  "KubrowPetPrints",
  "PendingRecipes",
  "Recipes",
  "MiscItems",
  "LevelKeys",
  "RawUpgrades",
  "Upgrades",
  "Arcanes",
] as const;

/** Envelope keys DE wraps inventory payloads in (object or JSON string). */
const ENVELOPE_KEYS = [
  "InventoryJson",
  "inventoryJson",
  "inventory_json",
  "payload",
  "data",
] as const;
const MAX_UNWRAP_DEPTH = 4;

export interface NormalizeOptions {
  fetchedAt: string;
  accountId?: string;
  rawPath?: string;
}

export class InventoryParseError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasLegacyShape(record: Record<string, unknown>): boolean {
  return Array.isArray(record.Inventory) || Array.isArray(record.ItemLevels);
}

function hasGroupedShape(record: Record<string, unknown>): boolean {
  return INVENTORY_CATEGORIES.some((category) => Array.isArray(record[category]));
}

function isInventoryShape(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && (hasLegacyShape(value) || hasGroupedShape(value));
}

/** Peel InventoryJson/payload/data envelopes (object or embedded JSON string,
 *  bounded depth) until an inventory shape shows up or there is nothing left. */
function unwrapEnvelope(value: unknown): unknown {
  let current = value;
  for (let depth = 0; depth < MAX_UNWRAP_DEPTH; depth += 1) {
    if (isInventoryShape(current)) return current;
    let next: unknown;
    if (isRecord(current)) {
      for (const key of ENVELOPE_KEYS) {
        if (current[key] !== undefined) {
          next = current[key];
          break;
        }
      }
    }
    if (typeof next === "string") {
      try {
        current = JSON.parse(next);
      } catch {
        return current; // envelope string is not JSON; nothing more to unwrap
      }
      continue;
    }
    if (isRecord(next)) {
      current = next;
      continue;
    }
    return current;
  }
  return current;
}

/** JSON.parse + envelope unwrap + shape guard; throws InventoryParseError
 *  when neither raw shape (at any envelope depth) is present. */
export function parseInventoryJson(text: string): RawInventory {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new InventoryParseError("inventory file is not valid JSON");
  }
  if (!isRecord(parsed)) {
    throw new InventoryParseError("inventory file is not an object");
  }
  const unwrapped = unwrapEnvelope(parsed);
  if (!isInventoryShape(unwrapped)) {
    throw new InventoryParseError(
      "inventory file has no inventory shape (expected Inventory/ItemLevels or grouped category arrays)",
    );
  }
  return unwrapped as RawInventory;
}

/** First non-empty string among `keys`, or "" when the row has none. */
function firstString(record: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value) return value;
  }
  return "";
}

function positiveCount(value: unknown): number {
  return typeof value === "number" && value > 0 ? value : 1;
}

/** Legacy ItemLevels Level field: positive -> floored, anything else -> 0. */
function legacyLevel(value: unknown): number {
  return typeof value === "number" && value > 0 ? Math.floor(value) : 0;
}

/**
 * Grouped-format mastery: XP is the mastery XP DE tracked on the row. Any
 * positive XP means the item was ranked at least once, so sub-rank progress
 * floors up to level 1 (the engine stages level > 0 as "built"); the cap
 * keeps oversized totals at MASTERY_LEVEL.
 */
function xpLevel(xp: unknown): number {
  if (typeof xp !== "number" || !Number.isFinite(xp) || xp <= 0) return 0;
  return Math.min(MASTERY_LEVEL, Math.max(1, Math.floor(xp / MASTERY_XP_PER_RANK)));
}

/**
 * Merge every raw shape into uniqueName -> ownership; malformed rows are
 * skipped, never fatal. Legacy semantics are preserved exactly: Inventory
 * rows add counts; ItemLevels rows only assert ownership (count stays when
 * the item was already seen, else 1) and contribute the mastery level.
 * Grouped rows add counts and derive the level from XP.
 */
export function normalizeInventory(raw: RawInventory, opts: NormalizeOptions): NormalizedInventory {
  const entries = new Map<string, InventoryEntry>();

  const addEntry = (key: string, count: number, level: number): void => {
    const prev = entries.get(key);
    const mergedLevel = Math.max(prev?.level ?? 0, level);
    entries.set(key, {
      count: (prev?.count ?? 0) + count,
      level: mergedLevel,
      mastered: mergedLevel >= MASTERY_LEVEL,
    });
  };

  // senpai-era format: count rows + mastery rows.
  for (const row of raw.Inventory ?? []) {
    if (!isRecord(row)) continue;
    const key = firstString(row, ["ItemTypeId", "ItemType"]);
    if (!key) continue;
    addEntry(key, positiveCount(row.ItemCount), 0);
  }
  for (const row of raw.ItemLevels ?? []) {
    if (!isRecord(row)) continue;
    const key = firstString(row, ["ItemTypeSA", "ItemType"]);
    if (!key) continue;
    const prev = entries.get(key);
    const mergedLevel = Math.max(prev?.level ?? 0, legacyLevel(row.Level));
    entries.set(key, {
      count: prev?.count ?? 1, // owned (it has a level slot) even if uncounted
      level: mergedLevel,
      mastered: mergedLevel >= MASTERY_LEVEL,
    });
  }

  // Current grouped format: category arrays of {ItemType, ItemCount, XP}.
  for (const category of INVENTORY_CATEGORIES) {
    const rows = raw[category];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (!isRecord(row)) continue;
      const key = firstString(row, ["ItemType"]);
      if (!key) continue;
      addEntry(key, positiveCount(row.ItemCount), xpLevel(row.XP));
    }
  }

  return {
    fetchedAt: opts.fetchedAt,
    accountId: opts.accountId ?? "",
    entries,
    rawPath: opts.rawPath ?? "",
  };
}
