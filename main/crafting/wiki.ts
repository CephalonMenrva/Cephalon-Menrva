// Wiki guide-page parsing (M6.8). The page
// https://wiki.warframe.com/w/Weapons_Required_as_Crafting_Ingredients lists
// usage as wikitext checklist bullets:
//
//   * {{Weapon|Cernos}} → {{Weapon|Mutalist Cernos}}
//   * {{Weapon|Bolto}} + {{Weapon|Bolto}} → {{Weapon|Akbolto}}
//
// The raw wikitext (?action=raw) is fetched instead of the rendered HTML so
// the parse does not depend on wiki markup/CSS. Pure functions only.

import type { ItemDbEntry } from "../data/itemDb/types";

export const WIKI_RAW_URL =
  "https://wiki.warframe.com/w/Weapons_Required_as_Crafting_Ingredients?action=raw";

/** One parsed checklist line, before name -> uniqueName mapping. */
export interface UsagePair {
  ingredient: string;
  /** Occurrences on the line ({{Weapon|Bolto}} + {{Weapon|Bolto}} = 2). */
  count: number;
  consumer: string;
}

const BULLET = /^\*\s*(.+?)\s*→\s*(.+)$/;

/** All {{Weapon|Name}} references in one wikitext fragment, in order. */
function weaponRefs(fragment: string): string[] {
  return [...fragment.matchAll(/\{\{Weapon\|([^}]+)\}\}/g)].map((m) => m[1]);
}

/** Parse all `* {{Weapon|X}} (+ {{Weapon|X}})* → {{Weapon|Y}}` bullets.
 *  Prose bullets, headings and notes are ignored; repeated pairs are merged
 *  with the highest multiplicity seen. */
export function parseUsageWikiText(text: string): UsagePair[] {
  const pairs = new Map<string, UsagePair>();
  for (const line of text.split(/\r?\n/)) {
    const m = BULLET.exec(line);
    if (!m) continue;
    const consumer = weaponRefs(m[2])[0];
    if (!consumer) continue;
    const counts = new Map<string, number>();
    for (const ingredient of weaponRefs(m[1])) {
      counts.set(ingredient, (counts.get(ingredient) ?? 0) + 1);
    }
    for (const [ingredient, count] of counts) {
      const key = `${ingredient} ${consumer}`;
      const prev = pairs.get(key);
      if (!prev || count > prev.count) pairs.set(key, { ingredient, count, consumer });
    }
  }
  return [...pairs.values()];
}

/** Case-insensitive display-name -> DB entry index (first row wins). */
export function buildDbNameIndex(entries: ItemDbEntry[]): Map<string, ItemDbEntry> {
  const index = new Map<string, ItemDbEntry>();
  for (const e of entries) {
    const key = e.name.toLowerCase();
    if (!index.has(key)) index.set(key, e);
  }
  return index;
}

/** Wiki names carry decorations the DB does not, e.g.
 *  "Dark Split-Sword (Heavy Blade)" vs "Dark Split-Sword". */
export function stripNameDecoration(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

/** Resolve one wiki weapon name against the DB index. */
export function lookupDbEntry(
  index: Map<string, ItemDbEntry>,
  name: string,
): ItemDbEntry | undefined {
  return index.get(name.toLowerCase()) ?? index.get(stripNameDecoration(name).toLowerCase());
}
