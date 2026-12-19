// Completion engine (SPEC §5): join item DB x normalized inventory into
// checklist entries with stages, plus summary aggregation. Pure functions —
// 100% coverage mandate; the IPC glue lives in completion/service.ts.

import type { ItemCategory, ItemDb, ItemDbEntry } from "../data/itemDb/types";
import { MASTERY_LEVEL } from "../inventory/normalize";
import type { NormalizedInventory } from "../inventory/types";
import type {
  CategorySummary,
  ChecklistEntry,
  ChecklistPart,
  CompletionOverrides,
  CompletionSummary,
  Stage,
  StageCounts,
} from "./types";

// Zaw stems/receivers/limbs have no single parent weapon entity, so they are
// not checklist rows (SPEC §1 scope: frames + weapons + parts under a parent).
export const CHECKLIST_EXCLUDED_TYPES: ReadonlySet<string> = new Set(["Zaw Component"]);

export function stageFor(dbEntry: ItemDbEntry, inv: NormalizedInventory | null): Stage {
  const own = inv?.entries.get(dbEntry.uniqueName) ?? undefined;
  const level = own?.level ?? 0;
  if (level >= MASTERY_LEVEL) return "mastered";
  // Owning the item itself means it was assembled — even at 0 XP (crafted but
  // never ranked, e.g. a fresh Lavos Prime) that stages as built. Blueprints
  // never land here: DE tracks them under their own …Blueprint uniqueNames,
  // so "partial" below is the only path for not-yet-assembled items.
  if (own) return "built";
  const parts = dbEntry.parts;
  if (parts.length > 0 && parts.some((p) => inv?.entries.has(p.uniqueName))) return "partial";
  return "missing";
}

function toParts(dbEntry: ItemDbEntry, inv: NormalizedInventory | null): ChecklistPart[] {
  return dbEntry.parts.map((p) => ({
    uniqueName: p.uniqueName,
    name: p.name,
    owned: inv?.entries.has(p.uniqueName) ?? false,
    icon: p.icon,
  }));
}

/** One checklist row from an item DB entry — shared by buildChecklist and
 *  buildExcluded so the two lists can never drift apart. */
function toEntry(e: ItemDbEntry, inv: NormalizedInventory | null, pinned: boolean): ChecklistEntry {
  return {
    uniqueName: e.uniqueName,
    name: e.name,
    category: e.category,
    type: e.type,
    isPrime: e.isPrime,
    stage: stageFor(e, inv),
    level: inv?.entries.get(e.uniqueName)?.level ?? 0,
    buildPrice: e.buildPrice,
    pinned,
    parts: toParts(e, inv),
    craftRequires: e.craftRequires.map((r) => ({
      uniqueName: r.uniqueName,
      name: r.name,
      icon: r.icon,
      needed: r.count,
      have: inv?.entries.get(r.uniqueName)?.count ?? 0,
    })),
    icon: e.icon,
  };
}

/** One checklist row per in-scope item DB entry, minus user exclusions. */
export function buildChecklist(
  db: ItemDb,
  inv: NormalizedInventory | null,
  overrides: CompletionOverrides,
): ChecklistEntry[] {
  const excluded = new Set(overrides.excluded);
  const pinned = new Set(overrides.pinned);
  const out: ChecklistEntry[] = [];
  for (const e of db.entries) {
    if (CHECKLIST_EXCLUDED_TYPES.has(e.type) || excluded.has(e.uniqueName)) continue;
    out.push(toEntry(e, inv, pinned.has(e.uniqueName)));
  }
  return out;
}

/**
 * The Excluded view's rows: user-excluded items as full checklist entries,
 * **newest first** (overrides.excluded is append-ordered, so walk it
 * backwards — a mis-click is easiest to undo from the top). Names that no
 * longer match a DB entry are skipped silently: there is nothing meaningful
 * to render and nothing to restore. The Zaw type filter does not apply —
 * exclusion is a user choice about rows they could see.
 */
export function buildExcluded(
  db: ItemDb,
  inv: NormalizedInventory | null,
  overrides: CompletionOverrides,
): ChecklistEntry[] {
  const byName = new Map(db.entries.map((e) => [e.uniqueName, e]));
  const pinned = new Set(overrides.pinned);
  const out: ChecklistEntry[] = [];
  for (let i = overrides.excluded.length - 1; i >= 0; i--) {
    const e = byName.get(overrides.excluded[i]);
    if (e) out.push(toEntry(e, inv, pinned.has(e.uniqueName)));
  }
  return out;
}

function emptyCounts(): StageCounts {
  return { missing: 0, partial: 0, built: 0, mastered: 0 };
}

export function percentMastered(mastered: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((mastered / total) * 1000) / 10;
}

function summarizeGroup(entries: ChecklistEntry[]): {
  total: number;
  percent: number;
  counts: StageCounts;
  prime: { total: number; mastered: number };
} {
  const counts = emptyCounts();
  const prime = { total: 0, mastered: 0 };
  for (const e of entries) {
    counts[e.stage]++;
    if (e.isPrime) {
      prime.total++;
      if (e.stage === "mastered") prime.mastered++;
    }
  }
  return {
    total: entries.length,
    percent: percentMastered(counts.mastered, entries.length),
    counts,
    prime,
  };
}

const CATEGORY_ORDER: ItemCategory[] = [
  "warframe",
  "primary",
  "secondary",
  "melee",
  "archwing",
  "companion",
  "modular",
  "railjack",
];

export function summarize(
  entries: ChecklistEntry[],
  inv: NormalizedInventory | null,
): CompletionSummary {
  const overall = summarizeGroup(entries);
  const byCategory: CategorySummary[] = [];
  for (const category of CATEGORY_ORDER) {
    const group = summarizeGroup(entries.filter((e) => e.category === category));
    if (group.total > 0) byCategory.push({ category, ...group });
  }
  return {
    hasInventory: inv !== null,
    inventoryFetchedAt: inv?.fetchedAt ?? null,
    total: overall.total,
    percent: overall.percent,
    counts: overall.counts,
    byCategory,
    easiest: rankEasiest(entries, 10),
  };
}

/**
 * Entries tracking at most one part (0 = the item *is* its blueprint, 1 = a
 * single component) give no farmability signal — thin tracking usually means
 * a market purchase, an alert, a quest, or an entire game mechanic, not a
 * farmable drop. Rank them as if this many extra parts were missing; the
 * value beats every multi-part entry's missing count in the bundled DB
 * (Chroma tracks 4 parts), so genuinely farmable targets always come first.
 */
const SINGLE_PART_PENALTY = 5;

/** Kuva weapons have no farmable blueprint — each one is the whole Kuva
 *  Fortress / Lich reseed mechanic, and the DB tracks them as plain
 *  blueprints. The name prefix is exact for the bundled DB: all 21 Kuva
 *  weapons match, nothing else does. */
function isKuvaWeapon(e: ChecklistEntry): boolean {
  return e.name.startsWith("Kuva ");
}

/** Sort key: missing parts, plus the single-part penalty. */
function easeScore(e: ChecklistEntry): number {
  const missing = e.parts.filter((p) => !p.owned).length;
  return (e.parts.length <= 1 ? SINGLE_PART_PENALTY : 0) + missing;
}

/**
 * "Next 10 easiest targets" (SPEC §6 dashboard): fewest missing craft parts
 * first, then cheapest craft price, then name. Mastered items never qualify.
 *
 * Two adjustments keep the list honest about real farmability:
 * - single-part entries carry {@link SINGLE_PART_PENALTY} extra "missing"
 *   parts (they usually hide a market/alert/quest/mechanic acquisition);
 * - Kuva weapons are hidden entirely while any normal target remains, and
 *   surface only when they are the last ones left.
 */
export function rankEasiest(entries: ChecklistEntry[], limit: number): ChecklistEntry[] {
  const pool = entries.filter((e) => e.stage !== "mastered");
  const normal = pool.filter((e) => !isKuvaWeapon(e));
  return (normal.length > 0 ? normal : pool)
    .sort((a, b) => {
      const pa = a.buildPrice ?? Number.MAX_SAFE_INTEGER;
      const pb = b.buildPrice ?? Number.MAX_SAFE_INTEGER;
      return easeScore(a) - easeScore(b) || pa - pb || a.name.localeCompare(b.name);
    })
    .slice(0, Math.max(0, limit));
}
