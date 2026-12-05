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
  /** The item this recipe produces (every real PEP row carries one). */
  resultType?: string;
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

/** Lowercase alphanumeric slug for case/space-insensitive name compares. */
function nameSlug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

interface RecipeIndex {
  /** resultType -> uniqueNames of the recipes producing that item. */
  byResultType: Map<string, string[]>;
  /** Recipe basename -> uniqueNames (duplicates kept for tie-breaks). */
  byBase: Map<string, string[]>;
}

function pushIndexed(map: Map<string, string[]>, key: string, uniqueName: string): void {
  const list = map.get(key);
  if (list) list.push(uniqueName);
  else map.set(key, [uniqueName]);
}

/**
 * Index PEP recipes two ways: by `resultType` (the exact item produced —
 * the reliable join) and by blueprint basename ("…/XBlueprint" ->
 * "XBlueprint", the legacy join kept as a fallback).
 */
function buildRecipeIndex(recipes: Record<string, RecipeRow>): RecipeIndex {
  const index: RecipeIndex = { byResultType: new Map(), byBase: new Map() };
  for (const [uniqueName, row] of Object.entries(recipes)) {
    if (row.resultType) pushIndexed(index.byResultType, row.resultType, uniqueName);
    pushIndexed(index.byBase, baseName(uniqueName), uniqueName);
  }
  return index;
}

/**
 * Of the recipes claiming to produce `targetUniqueName`, pick the one that
 * truly is its blueprint: first the canonical "<Target>Blueprint" basename,
 * else a basename whose stem slug-matches the item's display name (DE casing
 * quirks: entry base "GrineerHandCannon" vs recipe "BrakkBlueprint"). A tie
 * or no match returns null — showing another item's craft cost is worse
 * than showing none.
 */
function pickProducer(
  producers: string[] | undefined,
  targetUniqueName: string,
  displayName: string,
): string | null {
  if (!producers) return null;
  if (producers.length === 1) return producers[0];
  const wantBase = `${baseName(targetUniqueName)}Blueprint`;
  const canonical = producers.filter((p) => baseName(p) === wantBase);
  if (canonical.length === 1) return canonical[0];
  const slug = nameSlug(displayName);
  const byName = producers.filter((p) => {
    const base = baseName(p);
    return (
      nameSlug(base.endsWith("Blueprint") ? base.slice(0, -"Blueprint".length) : base) === slug
    );
  });
  return byName.length === 1 ? byName[0] : null;
}

/**
 * UniqueName of the recipe that builds `target` (an entry or one of its
 * parts), or null. Primary join: `resultType` === target uniqueName — the
 * exact item the recipe produces (fixes Prime weapons whose blueprint key
 * differs from the weapon's, e.g. CedoPrimeBlueprint -> PrimeCedoWeapon).
 * Fallback: the legacy basename join "<X>" -> "XBlueprint" (component parts
 * strip their "Component" suffix first), which still catches the sentinel
 * weapons whose recipes produce a differently-named internal item.
 */
function resolveRecipeUniqueName(
  target: { uniqueName: string; displayName: string },
  index: RecipeIndex,
): string | null {
  const byResult = pickProducer(
    index.byResultType.get(target.uniqueName),
    target.uniqueName,
    target.displayName,
  );
  if (byResult) return byResult;
  const base = baseName(target.uniqueName);
  const stem = base.endsWith("Component") ? base.slice(0, -"Component".length) : base;
  return pickProducer(index.byBase.get(`${stem}Blueprint`), target.uniqueName, target.displayName);
}

/**
 * Crafting ingredients for one item (P2 "blueprint parts … needed vs have"):
 * the item's own blueprint recipe plus every tracked component blueprint's
 * recipe, ingredients summed per resource. The item's own blueprint is a row
 * in the grid too (needed 1; the engine fills `have` from the inventory), so
 * the built item shows up as part of its own build. Names/icons resolve
 * through the same humanizer and PEP resource icons as the rest of the DB;
 * unknown rows degrade to a null icon (renderer falls back to a letter tile).
 */
export function craftRequirementsFor(
  entry: { uniqueName: string; name: string; icon?: string | null; parts: ItemPart[] },
  recipes: Record<string, RecipeRow>,
  resources: Record<string, ResourceRow>,
): CraftRequirement[] {
  const index = buildRecipeIndex(recipes);
  const total = new Map<string, number>();
  const sumRecipe = (recipeUniqueName: string): void => {
    for (const ing of recipes[recipeUniqueName].ingredients ?? []) {
      if (typeof ing?.ItemType !== "string" || !ing.ItemType) continue;
      if (typeof ing.ItemCount !== "number" || ing.ItemCount <= 0) continue;
      total.set(ing.ItemType, (total.get(ing.ItemType) ?? 0) + ing.ItemCount);
    }
  };
  const targets = [
    { uniqueName: entry.uniqueName, displayName: entry.name },
    ...entry.parts.map((p) => ({ uniqueName: p.uniqueName, displayName: p.name })),
  ];
  let ownResolved = false;
  for (const target of targets) {
    const recipeKey = resolveRecipeUniqueName(target, index);
    if (!recipeKey) continue;
    if (target.uniqueName === entry.uniqueName) ownResolved = true;
    sumRecipe(recipeKey);
  }
  const rows: CraftRequirement[] = [];
  // Own-blueprint tile: only when a recipe resolved for the item itself, and
  // never doubled when the recipe lists the item as its own ingredient.
  if (ownResolved && !total.has(entry.uniqueName)) {
    rows.push({
      uniqueName: entry.uniqueName,
      name: entry.name,
      icon: entry.icon ?? resources[entry.uniqueName]?.icon ?? null,
      count: 1,
    });
  }
  for (const [uniqueName, count] of total.entries()) {
    rows.push({
      uniqueName,
      name: humanizePartName(uniqueName),
      icon: resources[uniqueName]?.icon ?? null,
      count,
    });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name));
  return rows;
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
          { uniqueName: row.uniqueName, name: row.name, icon: pepRow?.icon ?? null, parts },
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
