// Raw inventory.php response -> NormalizedInventory (SPEC M3.1, TDD-first:
// this parser is the contract every acquisition path feeds). Pure functions
// over parsed JSON — 100% coverage mandate.

import type { InventoryEntry, NormalizedInventory } from "./types";

export const MASTERY_LEVEL = 30;

export interface RawInventory {
  Inventory?: Array<{
    ItemTypeId?: string;
    ItemCount?: number;
  }>;
  ItemLevels?: Array<{
    ItemTypeSA?: string;
    Level?: number;
  }>;
}

export interface NormalizeOptions {
  fetchedAt: string;
  accountId?: string;
  rawPath?: string;
}

export class InventoryParseError extends Error {}

/** JSON.parse + minimal shape guard; throws InventoryParseError otherwise. */
export function parseInventoryJson(text: string): RawInventory {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new InventoryParseError("inventory file is not valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new InventoryParseError("inventory file is not an object");
  }
  const raw = parsed as RawInventory;
  if (!Array.isArray(raw.Inventory) && !Array.isArray(raw.ItemLevels)) {
    throw new InventoryParseError("inventory file has neither Inventory nor ItemLevels");
  }
  return raw;
}

/**
 * Merge counts (from Inventory[]) and levels (from ItemLevels[]) by
 * uniqueName. Either source may be absent; duplicates sum counts and take
 * the max level. Malformed rows are skipped, never fatal.
 */
export function normalizeInventory(raw: RawInventory, opts: NormalizeOptions): NormalizedInventory {
  const entries = new Map<string, InventoryEntry>();

  for (const row of raw.Inventory ?? []) {
    const key = row?.ItemTypeId;
    if (typeof key !== "string" || !key) continue;
    const count = typeof row.ItemCount === "number" && row.ItemCount > 0 ? row.ItemCount : 1;
    const prev = entries.get(key);
    entries.set(key, {
      count: (prev?.count ?? 0) + count,
      level: prev?.level ?? 0,
      mastered: (prev?.level ?? 0) >= MASTERY_LEVEL,
    });
  }

  for (const row of raw.ItemLevels ?? []) {
    const key = row?.ItemTypeSA;
    if (typeof key !== "string" || !key) continue;
    const level = typeof row.Level === "number" && row.Level > 0 ? Math.floor(row.Level) : 0;
    const prev = entries.get(key);
    entries.set(key, {
      count: prev?.count ?? 1, // owned (it has a level slot) even if uncounted
      level: Math.max(prev?.level ?? 0, level),
      mastered: Math.max(prev?.level ?? 0, level) >= MASTERY_LEVEL,
    });
  }

  return {
    fetchedAt: opts.fetchedAt,
    accountId: opts.accountId ?? "",
    entries,
    rawPath: opts.rawPath ?? "",
  };
}
