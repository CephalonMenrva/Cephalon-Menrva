// Completion model (SPEC §1/§5). Consumed by the engine, the IPC service,
// and the renderer via shared/api.ts. Pure data — no Electron imports.

import type { ItemCategory } from "../data/itemDb/types";

export const STAGES = ["missing", "partial", "built", "mastered"] as const;
export type Stage = (typeof STAGES)[number];

export interface ChecklistPart {
  uniqueName: string;
  name: string;
  /** Component blueprint owned in inventory. */
  owned: boolean;
}

export interface ChecklistEntry {
  uniqueName: string;
  name: string;
  category: ItemCategory;
  /** WFCD type ("Warframe", "Rifle", …) — used for grouping/filters. */
  type: string;
  stage: Stage;
  /** Mastery level of the parent item (0 when not built). */
  level: number;
  /** Craft price from the item DB; powers the "easiest next" ranking. */
  buildPrice: number | null;
  pinned: boolean;
  parts: ChecklistPart[];
  /** WFM icon slug from the item DB (e.g. "AcceltraPrime.png"), UI plan M6.5. */
  icon: string | null;
}

export interface StageCounts {
  missing: number;
  partial: number;
  built: number;
  mastered: number;
}

export interface CategorySummary {
  category: ItemCategory;
  total: number;
  percent: number; // mastered/total, 0..100 rounded to 1 decimal
  counts: StageCounts;
}

export interface CompletionSummary {
  hasInventory: boolean;
  inventoryFetchedAt: string | null;
  total: number;
  percent: number;
  counts: StageCounts;
  byCategory: CategorySummary[];
  /** Top-10 easiest unmastered targets (dashboard "next targets" widget). */
  easiest: ChecklistEntry[];
}

/** User overrides (SPEC §5 completion-overrides.json). uniqueName lists. */
export interface CompletionOverrides {
  pinned: string[];
  excluded: string[];
}
