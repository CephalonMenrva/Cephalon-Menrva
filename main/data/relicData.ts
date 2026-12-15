// Relic table pipeline (SPEC M6.1a): join PEP ExportRelics (uniqueName ->
// era/category/quality) with the relic rows of drop-rows.json (rewards per
// tier+table) into one record per relic table. Pure functions — 100% coverage.

import type { DropRow } from "./dropData";

export interface PepRelicEntry {
  era?: string;
  category?: string;
  quality?: string;
  codexSecret?: boolean;
  /** DE asset path ("/Lotus/Interface/Icons/Relics/…png"); served by browse.wf. */
  icon?: string;
}

export type RelicState = "Exceptional" | "Intact" | "Flawless" | "Radiant";

export interface RelicVariant {
  state: RelicState;
  uniqueName: string;
  /** relic art for this quality; null when PEP has no icon for it. */
  icon: string | null;
}

export interface RelicReward {
  itemName: string;
  /** join key (normalizeItemKey) — links rewards to checklist items. */
  key: string;
  rarity: string | null;
  /** Intact-state chance (canonical display value); null without an Intact row. */
  chance: number | null;
  /**
   * Raw chance per refinement state — only states the drop data actually
   * carries for this reward (Requiem ETERNA is Intact-only; a table with a
   * single state simply omits the others). Feeds the relic odds math.
   */
  chances: Partial<Record<RelicState, number>>;
}

export interface RelicTable {
  /** display id, e.g. "Axi A1". */
  id: string;
  tier: string;
  table: string;
  /** the four quality variants from PEP; [] when PEP has no entry. */
  variants: RelicVariant[];
  /** deduped rewards across all refinement-state rows (per-state chances). */
  rewards: RelicReward[];
}

export interface RelicDb {
  schema: number;
  builtAt: string;
  sources: { pep: string; drops: string };
  tables: RelicTable[];
}

/** PEP projection quality -> in-game relic state (drop tables' naming). */
export const QUALITY_STATE: Record<string, RelicState> = {
  VPQ_BRONZE: "Exceptional",
  VPQ_SILVER: "Intact",
  VPQ_GOLD: "Flawless",
  VPQ_PLATINUM: "Radiant",
};

const STATE_ORDER: RelicState[] = ["Exceptional", "Intact", "Flawless", "Radiant"];

/** Display order: classic tiers first, then newer eras alphabetically. */
const TIER_ORDER = ["Lith", "Meso", "Neo", "Axi", "Requiem", "Vanguard"];

export function tierRank(tier: string): number {
  const i = TIER_ORDER.indexOf(tier);
  return i === -1 ? TIER_ORDER.length : i;
}

/** "A1" < "A10" < "A2": letter prefix, then numeric suffix. */
export function compareTables(a: string, b: string): number {
  const ma = /^([A-Za-z]+)(\d+)?$/.exec(a);
  const mb = /^([A-Za-z]+)(\d+)?$/.exec(b);
  const pa: [string, number] = ma ? [ma[1].toUpperCase(), Number(ma[2] ?? 0)] : [a, 0];
  const pb: [string, number] = mb ? [mb[1].toUpperCase(), Number(mb[2] ?? 0)] : [b, 0];
  return pa[0] < pb[0] ? -1 : pa[0] > pb[0] ? 1 : pa[1] - pb[1];
}

/** Refinement state suffix the drop flattener writes into `place`. */
const STATE_SUFFIX = /\((Exceptional|Intact|Flawless|Radiant)\)$/;

/**
 * One record per relic table that has drop-reward data. PEP adds the four
 * ownership variants (uniqueNames as they appear in inventory.php); PEP-only
 * tables without reward rows (and V-style family tables) are left out — the
 * grid is about what can drop, not a full codex.
 */
export function buildRelicTables(
  pepRelics: Record<string, PepRelicEntry>,
  dropRows: DropRow[],
): RelicTable[] {
  const variantsByPair = new Map<string, RelicVariant[]>();
  for (const [uniqueName, entry] of Object.entries(pepRelics)) {
    if (!entry.era || !entry.category) continue;
    const state = QUALITY_STATE[entry.quality ?? ""];
    if (!state) continue;
    const pair = `${entry.era}|${entry.category}`;
    const list = variantsByPair.get(pair) ?? [];
    if (!list.some((v) => v.state === state))
      list.push({ state, uniqueName, icon: entry.icon ?? null });
    variantsByPair.set(pair, list);
  }

  const tables = new Map<string, RelicTable>();
  for (const r of dropRows) {
    if (r.source !== "relic" || !r.relicTier || !r.relicName) continue;
    const m = STATE_SUFFIX.exec(r.place);
    const state = m ? (m[1] as RelicState) : undefined;
    const pair = `${r.relicTier}|${r.relicName}`;
    const id = `${r.relicTier} ${r.relicName}`;
    let table = tables.get(id);
    if (!table) {
      table = { id, tier: r.relicTier, table: r.relicName, variants: [], rewards: [] };
      tables.set(id, table);
    }
    let reward = table.rewards.find((w) => w.key === r.key);
    if (!reward) {
      reward = {
        itemName: r.itemName,
        key: r.key,
        rarity: r.rarity,
        chance: state === "Intact" ? r.chance : null,
        chances: {},
      };
      table.rewards.push(reward);
    }
    // First row per (key, state) wins — mirrors the old Intact-only dedupe.
    if (state !== undefined && r.chance !== null && reward.chances[state] === undefined) {
      reward.chances[state] = r.chance;
    }
    if (state === "Intact" && reward.chance === null) reward.chance = r.chance;
    if (table.variants.length === 0) table.variants = variantsByPair.get(pair) ?? [];
  }

  const out = [...tables.values()];
  for (const t of out) {
    t.variants.sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state));
    t.rewards.sort((a, b) => a.itemName.localeCompare(b.itemName));
  }
  out.sort((a, b) => tierRank(a.tier) - tierRank(b.tier) || compareTables(a.table, b.table));
  return out;
}
