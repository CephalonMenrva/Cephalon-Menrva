// Item DB merge (SPEC M2.1/M2.2): @wfcd/items rows (English names, parts,
// masterable flag) enriched with PEP variant classification. Pure functions:
// inputs are parsed JSON slices, so golden fixture tests give 100%.

import type { CraftRequirement, ItemCategory, ItemDbEntry, ItemPart, VariantType } from "./types";
import { VARIANT_TYPES } from "./types";

// Raw shapes (only the fields we consume).
export interface WfcdRow {
  uniqueName?: string;
  name?: string;
  type?: string;
  masterable?: boolean;
  isPrime?: boolean;
  tradable?: boolean;
  buildPrice?: number;
  components?: Array<{ uniqueName?: string; itemCount?: number }>;
}

export interface PepRow {
  name?: string; // i18n key — unused; kept for shape fidelity
  parentName?: string;
  variantType?: string;
  /** DE asset path ("/Lotus/Interface/Icons/…png"); served by browse.wf. */
  icon?: string;
}

/** PEP ExportRecipes row (only the fields we consume). */
export interface RecipeRow {
  ingredients?: Array<{ ItemType?: string; ItemCount?: number }>;
}

/** PEP ExportResources row — the icon source for ingredient tiles. */
export interface ResourceRow {
  icon?: string;
}

export interface MergeInput {
  /** @wfcd/items rows by checklist category. */
  wfcd: Partial<Record<ItemCategory, WfcdRow[]>>;
  /** PEP ExportWarframes + ExportWeapons merged, keyed by uniqueName. */
  pep: Record<string, PepRow>;
  /** PEP ExportRecipes, keyed by blueprint uniqueName (optional: merge
   *  callers without recipe data simply get empty craftRequires). */
  recipes?: Record<string, RecipeRow>;
  /** PEP ExportResources, keyed by ingredient uniqueName. */
  resources?: Record<string, ResourceRow>;
}

const KNOWN_VARIANTS = new Set<string>(VARIANT_TYPES);

/** "/…/AshPrimeChassisComponent" -> "Ash Prime Chassis" (Neuroptics alias per game UI). */
export function humanizePartName(partUniqueName: string): string {
  const last = partUniqueName.slice(partUniqueName.lastIndexOf("/") + 1).replace(/Component$/, "");
  const spaced = last
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2");
  // Game UI & drop tables call the head part "Neuroptics", PEP calls it Helmet.
  return spaced.replace(/(^|\s)Helmet$/, "$1Neuroptics");
}

function toVariantType(value: string | undefined): VariantType | null {
  if (value && KNOWN_VARIANTS.has(value)) return value as VariantType;
  return null;
}

function collectParts(row: WfcdRow, resources: Record<string, ResourceRow>): ItemPart[] {
  const parts: ItemPart[] = [];
  for (const comp of row.components ?? []) {
    // Only true sub-components; resources (Orokin Cells, alloys…) and the
    // item's own blueprint are not part-status trackable.
    if (!comp.uniqueName || !comp.uniqueName.endsWith("Component")) continue;
    parts.push({
      uniqueName: comp.uniqueName,
      name: humanizePartName(comp.uniqueName),
      icon: resources[comp.uniqueName]?.icon ?? null,
    });
  }
  parts.sort((a, b) => a.name.localeCompare(b.name));
  return parts;
}

/** Last path segment of a uniqueName ("/a/b/C" -> "C"). */
function baseName(uniqueName: string): string {
  return uniqueName.slice(uniqueName.lastIndexOf("/") + 1);
}

/**
 * Recipe lookup by blueprint basename ("…/Weapons/BratonBlueprint" ->
 * "BratonBlueprint"). Basenames shared by two recipes are ambiguous and get
 * dropped entirely — showing another item's craft cost is worse than none.
 */
function recipeIndex(recipes: Record<string, RecipeRow>): Map<string, RecipeRow | null> {
  const byBase = new Map<string, RecipeRow | null>();
  for (const [uniqueName, row] of Object.entries(recipes)) {
    const base = baseName(uniqueName);
    if (byBase.has(base)) byBase.set(base, null);
    else byBase.set(base, row);
  }
  return byBase;
}

function lookupRecipe(
  index: Map<string, RecipeRow | null>,
  blueprintBase: string,
): RecipeRow | null {
  return index.get(`${blueprintBase}Blueprint`) ?? null;
}

/**
 * Crafting ingredients for one item (P2 "blueprint parts … needed vs have"):
 * every recipe of the item itself ("<Base>Blueprint") plus every tracked
 * component blueprint ("<Part base minus Component>Blueprint"), ingredients
 * summed per resource. Names/icons resolve through the same humanizer and
 * PEP resource icons as the rest of the DB; unknown rows degrade to a null
 * icon (renderer falls back to a letter tile).
 */
export function craftRequirementsFor(
  entry: { uniqueName: string; parts: ItemPart[] },
  recipes: Record<string, RecipeRow>,
  resources: Record<string, ResourceRow>,
): CraftRequirement[] {
  const index = recipeIndex(recipes);
  const total = new Map<string, number>();
  const bases = [baseName(entry.uniqueName), ...entry.parts.map((p) => baseName(p.uniqueName))];
  for (const base of bases) {
    const recipe = lookupRecipe(index, base.endsWith("Component") ? base.slice(0, -9) : base);
    if (!recipe) continue;
    for (const ing of recipe.ingredients ?? []) {
      if (typeof ing?.ItemType !== "string" || !ing.ItemType) continue;
      if (typeof ing.ItemCount !== "number" || ing.ItemCount <= 0) continue;
      total.set(ing.ItemType, (total.get(ing.ItemType) ?? 0) + ing.ItemCount);
    }
  }
  return [...total.entries()]
    .map(([uniqueName, count]) => ({
      uniqueName,
      name: humanizePartName(uniqueName),
      icon: resources[uniqueName]?.icon ?? null,
      count,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Merge into checklist entries. An entry is tracked iff WFCD marks it
 * masterable and it has both uniqueName and name (2.2: every variant —
 * Prime / Dex / Kuva / Mk-I / base — keeps its own uniqueName = own entry).
 */
export function mergeItemDb(input: MergeInput): ItemDbEntry[] {
  const entries: ItemDbEntry[] = [];
  for (const [category, rows] of Object.entries(input.wfcd) as [ItemCategory, WfcdRow[]][]) {
    for (const row of rows ?? []) {
      if (row.masterable !== true) continue;
      if (!row.uniqueName || !row.name) continue;
      const pepRow = input.pep[row.uniqueName];
      const parts = collectParts(row, input.resources ?? {});
      entries.push({
        uniqueName: row.uniqueName,
        name: row.name,
        category,
        type: row.type ?? category,
        isPrime: row.isPrime === true,
        variantType: toVariantType(pepRow?.variantType),
        baseUniqueName: null, // resolved below
        parts,
        craftRequires: craftRequirementsFor(
          { uniqueName: row.uniqueName, parts },
          input.recipes ?? {},
          input.resources ?? {},
        ),
        tradable: row.tradable === true,
        buildPrice: typeof row.buildPrice === "number" ? row.buildPrice : null,
        // PEP's DE asset path; the legacy WFCD imageName slugs no longer
        // resolve on any CDN, so they are not a fallback.
        icon: pepRow?.icon ?? null,
      });
    }
  }

  // Variant -> base pairing (2.2). PEP links weapon variants directly to the
  // base item's uniqueName, but frames share a "…BaseSuit" pseudo-parent, so
  // try direct first, then a VT_NORMAL sibling under the shared parent.
  const byParent = new Map<string, ItemDbEntry[]>();
  for (const e of entries) {
    const parent = input.pep[e.uniqueName]?.parentName;
    if (!parent) continue;
    const list = byParent.get(parent) ?? [];
    list.push(e);
    byParent.set(parent, list);
  }
  const byUniqueName = new Map(entries.map((e) => [e.uniqueName, e]));
  for (const e of entries) {
    if (e.variantType !== "VT_PRIME" && e.variantType !== "VT_VARIANT") continue;
    const parent = input.pep[e.uniqueName]?.parentName ?? "";
    const direct = byUniqueName.get(parent);
    if (direct && direct.variantType === "VT_NORMAL") {
      e.baseUniqueName = direct.uniqueName;
      continue;
    }
    const siblings = byParent.get(parent) ?? [];
    const base = siblings.find(
      (s) => s.uniqueName !== e.uniqueName && s.variantType === "VT_NORMAL",
    );
    e.baseUniqueName = base ? base.uniqueName : null;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name) || a.uniqueName.localeCompare(b.uniqueName));
  return entries;
}
