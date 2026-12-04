// Item DB types (SPEC §5). Pure data — no Electron imports (coverage mandate).

export type ItemCategory =
  | "warframe"
  | "primary"
  | "secondary"
  | "melee"
  | "archwing"
  | "companion"
  | "modular"
  | "railjack";

// PEP variant taxonomy (subset observed in ExportWarframes/ExportWeapons).
export const VARIANT_TYPES = [
  "VT_NORMAL",
  "VT_PRIME",
  "VT_VARIANT",
  "VT_STARTER",
  "VT_SYNDICATE",
  "VT_KUVA",
] as const;
export type VariantType = (typeof VARIANT_TYPES)[number];

export interface ItemPart {
  uniqueName: string;
  /** Display name derived from the part uniqueName, e.g. "Ash Prime Chassis". */
  name: string;
}

export interface ItemDbEntry {
  uniqueName: string;
  name: string;
  category: ItemCategory;
  /** WFCD type: "Warframe", "Pistol", "Rifle", "Shotgun", "Melee", … */
  type: string;
  isPrime: boolean;
  variantType: VariantType | null;
  /** For variants (Prime etc.): the base item's uniqueName, if tracked. */
  baseUniqueName: string | null;
  /** Craft sub-components that are separately tracked/droppable. */
  parts: ItemPart[];
  tradable: boolean;
  buildPrice: number | null;
  icon: string | null;
}

export interface ItemDbSources {
  pep: string; // package version
  wfcdItems: string;
}

export interface ItemDb {
  schema: 1;
  builtAt: string; // ISO
  sources: ItemDbSources;
  entries: ItemDbEntry[];
}
