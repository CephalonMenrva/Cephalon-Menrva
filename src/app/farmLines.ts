// Farm-location text helpers (shared): the item detail popup renders drop
// rows as an expandable section behind its ⓘ button; the next-easiest grid
// folds the same rows into its chip hover tooltips (2026-12-18 request).
// Pure string formatting over the drop-table rows from api.getDropSources.

import type { DropRow } from "../../shared/api";

/** One drop row as a line: "Eurasia / Exterminate (rot C, 12.5%)". */
export function dropRowLine(r: DropRow): string {
  const bits: string[] = [];
  if (r.relicTier) bits.push(`${r.relicTier}${r.relicName ? ` ${r.relicName}` : ""}`);
  if (r.rotation) bits.push(`rot ${r.rotation}`);
  if (r.chance != null) bits.push(`${r.chance}%`);
  const suffix = bits.length > 0 ? ` (${bits.join(", ")})` : "";
  return `${r.place}${suffix}`;
}

/** Multi-line `title` suffix listing where an item can be hunted — appended
 *  to a chip's tooltip. Empty when the drop tables have nothing for it, so
 *  chips with no known farm spot keep their plain one-line tooltip. */
export function farmTitleSuffix(rows: DropRow[] | undefined): string {
  if (!rows || rows.length === 0) return "";
  return `\nFarm at:\n${rows.map((r) => `· ${dropRowLine(r)}`).join("\n")}`;
}
