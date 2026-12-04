// Crafting-ingredient usage model (M6.8): which weapons are consumed as
// crafting materials by other weapons. Pure data — no Electron imports.
// Sourced at runtime from the WARFRAME Wiki guide page, with a bundled
// WFCD-derived fallback baked in by db:build.

/** One "ingredient weapon is consumed by consumer weapon" edge. */
export interface CraftingUsageEdge {
  /** uniqueName of the weapon consumed as a material. */
  ingredient: string;
  /** Display name of the ingredient (English, matches the item DB). */
  ingredientName: string;
  /** How many are consumed per craft (Bolto -> Akbolto needs 2). */
  count: number;
  /** uniqueName of the weapon whose blueprint consumes it. */
  consumer: string;
  /** Display name of the consuming weapon. */
  consumerName: string;
}

/** Payload served over IPC.CRAFTING_GET_USAGE. */
export interface CraftingUsage {
  /** "wiki" = fetched live from the guide page; "bundled" = db:build fallback. */
  source: "wiki" | "bundled";
  /** ISO timestamp of when this payload was computed. */
  generatedAt: string;
  edges: CraftingUsageEdge[];
  /** Wiki weapon names that matched no item-DB entry (diagnostics; empty
   *  for the bundled source, which is keyed by uniqueName already). */
  unmapped: string[];
}

/** Shape of resources/crafting-usage.json (written by db:build). */
export interface BundledCraftingUsage {
  schema: number;
  builtAt: string;
  source: string;
  edges: CraftingUsageEdge[];
}
