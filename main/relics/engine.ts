// Relic tracking engine (SPEC M6.1): join owned relic variants (inventory)
// and "still needed" prime parts (completion checklist) onto each relic
// table. Pure functions — 100% coverage mandate.

import type { ChecklistEntry } from "../completion/types";
import { resolveKey } from "../data/dropData";
import type { RelicReward, RelicState, RelicTable } from "../data/relicData";
import type { NormalizedInventory } from "../inventory/types";

export interface RelicOwnership {
  /** copy counts per state, 0 when the variant is not in the inventory. */
  states: Record<string, number>;
  total: number;
  anyOwned: boolean;
}

/**
 * One table reward as shown in the detail popup: the raw drop plus whether
 * the account already has it — owned rows get the "already dropped"
 * indicator, the rest keep the full odds treatment.
 */
export interface RelicRewardView extends RelicReward {
  /** the account already has this drop (mastered/built item or owned part). */
  owned: boolean;
}

export interface RelicEntry {
  id: string;
  tier: string;
  table: string;
  own: RelicOwnership;
  /**
   * Tile art: the icon of the best-quality copy owned, else the standard
   * Intact art, else any variant art PEP carries; null -> text fallback.
   */
  icon: string | null;
  /** rewards this relic can drop that the account still needs. */
  helps: RelicReward[];
  /**
   * 2026-12-20: one of the still-needed rewards belongs to a pinned
   * ("working on") checklist item — the overlay's pinned filters key on
   * this. Pinned items that need nothing from relics never flag.
   */
  pinnedRelated: boolean;
  /**
   * Every reward the table can drop — needed first, then alphabetical —
   * each flagged `owned` so the popup can show the full drop list with
   * "already dropped" indicators instead of only the remainder.
   */
  rewards: RelicRewardView[];
  /**
   * Raw per-state chance totals over ALL table rewards (not just `helps`) —
   * the odds-math normalizer for tables whose upstream rows don't sum to
   * 100 (Meso D1's missing common). ≈100 for healthy tables; a state key is
   * absent when no reward carries that state.
   */
  chanceSums: Partial<Record<RelicState, number>>;
}

const SUM_STATE_ORDER: RelicState[] = ["Exceptional", "Intact", "Flawless", "Radiant"];

/** Sum the raw per-state chances across a table's rewards. */
export function tableChanceSums(table: RelicTable): Partial<Record<RelicState, number>> {
  const sums: Partial<Record<RelicState, number>> = {};
  for (const r of table.rewards)
    for (const s of SUM_STATE_ORDER) {
      const c = r.chances[s];
      if (c !== undefined) sums[s] = (sums[s] ?? 0) + c;
    }
  return sums;
}

/** Best-first quality order used to pick the owned relic's art. */
const ART_STATE_ORDER: RelicState[] = ["Radiant", "Flawless", "Intact", "Exceptional"];

/**
 * Pick one icon for a tile/row: art of the highest-quality copy the player
 * owns (relics are colour-coded by quality in game); nothing owned shows the
 * standard Intact art; falls back to any variant art PEP provides.
 */
export function relicArtIcon(table: RelicTable, own: RelicOwnership): string | null {
  const byState = new Map(table.variants.map((v) => [v.state, v.icon]));
  for (const state of ART_STATE_ORDER) {
    if ((own.states[state] ?? 0) > 0) {
      const icon = byState.get(state);
      if (icon !== null && icon !== undefined) return icon;
    }
  }
  const intact = byState.get("Intact");
  if (intact !== null && intact !== undefined) return intact;
  return table.variants.find((v) => v.icon !== null)?.icon ?? null;
}

export interface RelicTierStat {
  tier: string;
  total: number;
  owned: number;
}

export interface RelicView {
  hasInventory: boolean;
  totalTables: number;
  ownedTables: number;
  /** needed = tables with at least one reward for an unmastered item. */
  neededTables: number;
  byTier: RelicTierStat[];
  entries: RelicEntry[];
}

/**
 * Keys of blueprints/parts the account still wants:
 * - multi-part items: every part not owned, unless the item is mastered;
 * - single-piece items: the blueprint itself, only while stage is missing
 *   (a built item already has it, and mastered items don't need duplicates).
 */
export function neededRewardKeys(entries: ChecklistEntry[]): Set<string> {
  const need = new Set<string>();
  for (const e of entries) {
    if (e.stage === "mastered") continue;
    if (e.parts.length === 0) {
      if (e.stage === "missing") need.add(resolveKey(e.name));
      continue;
    }
    for (const p of e.parts) if (!p.owned) need.add(resolveKey(p.name));
  }
  return need;
}

/**
 * Reward keys the account already has: everything the checklist knows about
 * (item names plus part names) minus what is still needed. Mastered items
 * count as owned even when their parts were consumed at build time.
 */
export function ownedRewardKeys(entries: ChecklistEntry[]): Set<string> {
  const owned = new Set<string>();
  for (const e of entries) {
    owned.add(resolveKey(e.name));
    for (const p of e.parts) owned.add(resolveKey(p.name));
  }
  for (const k of neededRewardKeys(entries)) owned.delete(k);
  return owned;
}

export function relicOwnership(table: RelicTable, inv: NormalizedInventory | null): RelicOwnership {
  const states: Record<string, number> = {};
  let total = 0;
  for (const v of table.variants) {
    const count = inv?.entries.get(v.uniqueName)?.count ?? 0;
    states[v.state] = count;
    total += count;
  }
  return { states, total, anyOwned: total > 0 };
}

export function buildRelicView(
  tables: RelicTable[],
  inv: NormalizedInventory | null,
  checklist: ChecklistEntry[],
): RelicView {
  const need = neededRewardKeys(checklist);
  const have = ownedRewardKeys(checklist);
  // Reward keys of pinned ("working on") items: item names plus every part,
  // so a relic dropping any of them counts as related to the star list.
  const pinnedKeys = new Set<string>();
  for (const e of checklist) {
    if (!e.pinned) continue;
    pinnedKeys.add(resolveKey(e.name));
    for (const p of e.parts) pinnedKeys.add(resolveKey(p.name));
  }
  const entries: RelicEntry[] = tables.map((t) => {
    const own = relicOwnership(t, inv);
    const helps = t.rewards.filter((r) => need.has(resolveKey(r.itemName)));
    // Needed first, then the rest — stable sort keeps the engine's
    // alphabetical reward order inside each group.
    const rewards: RelicRewardView[] = t.rewards
      .map((r) => ({ ...r, owned: have.has(r.key) }))
      .sort((a, b) => Number(need.has(b.key)) - Number(need.has(a.key)));
    return {
      id: t.id,
      tier: t.tier,
      table: t.table,
      own,
      icon: relicArtIcon(t, own),
      helps,
      pinnedRelated: helps.some((h) => pinnedKeys.has(resolveKey(h.itemName))),
      rewards,
      chanceSums: tableChanceSums(t),
    };
  });

  const byTierMap = new Map<string, RelicTierStat>();
  for (const e of entries) {
    const s = byTierMap.get(e.tier) ?? { tier: e.tier, total: 0, owned: 0 };
    s.total += 1;
    if (e.own.anyOwned) s.owned += 1;
    byTierMap.set(e.tier, s);
  }

  return {
    hasInventory: inv !== null,
    totalTables: entries.length,
    ownedTables: entries.reduce((n, e) => n + (e.own.anyOwned ? 1 : 0), 0),
    neededTables: entries.reduce((n, e) => n + (e.helps.length > 0 ? 1 : 0), 0),
    byTier: [...byTierMap.values()],
    entries,
  };
}

/** Filter + sort for the grid: owned-first or needed-first tie-break order. */
export type RelicFilter = "all" | "owned" | "needed" | "missing";

export function filterRelicEntries(entries: RelicEntry[], filter: RelicFilter): RelicEntry[] {
  const kept = entries.filter((e) =>
    filter === "all"
      ? true
      : filter === "owned"
        ? e.own.anyOwned
        : filter === "needed"
          ? e.helps.length > 0
          : !e.own.anyOwned,
  );
  return [...kept].sort((a, b) => b.helps.length - a.helps.length || b.own.total - a.own.total);
}
