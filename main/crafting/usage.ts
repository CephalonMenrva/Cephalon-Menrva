// Crafting-usage computation (M6.8), pure and fully unit-tested:
// live wiki fetch + name mapping, with the bundled WFCD-derived resource as
// the offline fallback. The Electron/fs boundary lives in service.ts.

import type { ItemDb, ItemDbEntry } from "../data/itemDb/types";
import type { BundledCraftingUsage, CraftingUsage, CraftingUsageEdge } from "./types";
import { buildDbNameIndex, lookupDbEntry, parseUsageWikiText, type UsagePair } from "./wiki";

/** Map parsed wiki pairs to uniqueName-keyed edges via the item DB. */
export function mapUsageToEntries(
  pairs: UsagePair[],
  index: Map<string, ItemDbEntry>,
): { edges: CraftingUsageEdge[]; unmapped: string[] } {
  const edges = new Map<string, CraftingUsageEdge>();
  const unmapped = new Set<string>();
  for (const pair of pairs) {
    const ingredient = lookupDbEntry(index, pair.ingredient);
    const consumer = lookupDbEntry(index, pair.consumer);
    if (!ingredient || !consumer) {
      if (!ingredient) unmapped.add(pair.ingredient);
      if (!consumer) unmapped.add(pair.consumer);
      continue;
    }
    const key = `${ingredient.uniqueName} ${consumer.uniqueName}`;
    const prev = edges.get(key);
    if (!prev || pair.count > prev.count) {
      edges.set(key, {
        ingredient: ingredient.uniqueName,
        ingredientName: ingredient.name,
        count: pair.count,
        consumer: consumer.uniqueName,
        consumerName: consumer.name,
      });
    }
  }
  return { edges: [...edges.values()], unmapped: [...unmapped].sort() };
}

/** Minimal WFCD row shape for the bundled fallback derivation. */
export interface WfcdUsageRow {
  uniqueName?: string;
  name?: string;
  components?: Array<{ uniqueName?: string; itemCount?: number }>;
}

/** Stable order for served/persisted edges. */
export function sortUsageEdges(edges: CraftingUsageEdge[]): CraftingUsageEdge[] {
  return [...edges].sort(
    (a, b) =>
      a.ingredientName.localeCompare(b.ingredientName) ||
      a.consumerName.localeCompare(b.consumerName),
  );
}

/** Offline fallback derivation (runs at db:build time over @wfcd/items):
 *  a weapon row whose components include another weapon row (not a
 *  *Component blueprint part) consumes it. Multiplicity is the max of the
 *  component's itemCount and how often it is listed for that blueprint. */
export function deriveCraftingEdges(rows: WfcdUsageRow[]): CraftingUsageEdge[] {
  const byUnique = new Map<string, { uniqueName: string; name: string }>();
  for (const row of rows) {
    if (row.uniqueName && row.name)
      byUnique.set(row.uniqueName, { uniqueName: row.uniqueName, name: row.name });
  }
  const edges = new Map<string, CraftingUsageEdge>();
  for (const row of rows) {
    const consumer = row.uniqueName ? byUnique.get(row.uniqueName) : undefined;
    if (!consumer) continue;
    const listed = new Map<string, { count: number; itemCount: number }>();
    for (const comp of row.components ?? []) {
      if (!comp.uniqueName || !byUnique.has(comp.uniqueName)) continue; // resources & blueprint parts
      const prev = listed.get(comp.uniqueName);
      const itemCount = typeof comp.itemCount === "number" ? comp.itemCount : 1;
      listed.set(comp.uniqueName, {
        count: (prev?.count ?? 0) + 1,
        itemCount: Math.max(prev?.itemCount ?? 0, itemCount),
      });
    }
    for (const [ingredientUnique, { count, itemCount }] of listed) {
      const ingredient = byUnique.get(ingredientUnique)!;
      const key = `${ingredientUnique} ${consumer.uniqueName}`;
      const prev = edges.get(key);
      const finalCount = Math.max(count, itemCount);
      if (!prev || finalCount > prev.count) {
        edges.set(key, {
          ingredient: ingredient.uniqueName,
          ingredientName: ingredient.name,
          count: finalCount,
          consumer: consumer.uniqueName,
          consumerName: consumer.name,
        });
      }
    }
  }
  return sortUsageEdges([...edges.values()]);
}

/** Validate + normalize resources/crafting-usage.json contents. Throws on
 *  anything structurally wrong (the caller falls back to "no usage data"). */
export function parseBundledUsageJson(text: string): BundledCraftingUsage {
  const raw: unknown = JSON.parse(text);
  if (
    typeof raw !== "object" ||
    raw === null ||
    !Array.isArray((raw as { edges?: unknown }).edges)
  ) {
    throw new Error("crafting-usage.json: expected an object with an edges array");
  }
  const obj = raw as { schema?: unknown; builtAt?: unknown; source?: unknown; edges: unknown[] };
  const edges: CraftingUsageEdge[] = [];
  for (const e of obj.edges) {
    if (typeof e !== "object" || e === null) continue;
    const edge = e as Record<string, unknown>;
    if (
      typeof edge.ingredient !== "string" ||
      typeof edge.ingredientName !== "string" ||
      typeof edge.consumer !== "string" ||
      typeof edge.consumerName !== "string" ||
      typeof edge.count !== "number" ||
      edge.count < 1
    ) {
      continue; // drop malformed rows instead of failing the whole file
    }
    edges.push({
      ingredient: edge.ingredient,
      ingredientName: edge.ingredientName,
      count: edge.count,
      consumer: edge.consumer,
      consumerName: edge.consumerName,
    });
  }
  return {
    schema: typeof obj.schema === "number" ? obj.schema : 0,
    builtAt: typeof obj.builtAt === "string" ? obj.builtAt : "",
    source: typeof obj.source === "string" ? obj.source : "",
    edges: sortUsageEdges(edges),
  };
}

export interface CraftingUsageDeps {
  getItemDb: () => Promise<ItemDb>;
  /** Raw wikitext of the guide page; must reject on network/HTTP failure. */
  fetchWikiText: () => Promise<string>;
  /** Contents of the bundled crafting-usage.json fallback. */
  readBundledText: () => Promise<string>;
  now: () => Date;
}

/** Compute the usage payload: prefer the live wiki, fall back to the
 *  bundled WFCD-derived data on any failure (offline, page moved, DB names
 *  no longer matching). An item-DB failure is fatal — everything else
 *  degrades gracefully. */
export async function computeCraftingUsage(deps: CraftingUsageDeps): Promise<CraftingUsage> {
  const generatedAt = deps.now().toISOString();
  const db = await deps.getItemDb();
  try {
    const pairs = parseUsageWikiText(await deps.fetchWikiText());
    if (pairs.length === 0) throw new Error("guide page has no usage lines");
    const { edges, unmapped } = mapUsageToEntries(pairs, buildDbNameIndex(db.entries));
    if (edges.length === 0) throw new Error("no wiki weapon names matched the item DB");
    return { source: "wiki", generatedAt, edges: sortUsageEdges(edges), unmapped };
  } catch {
    const bundled = parseBundledUsageJson(await deps.readBundledText());
    return { source: "bundled", generatedAt, edges: bundled.edges, unmapped: [] };
  }
}
