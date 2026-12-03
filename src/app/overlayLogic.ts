// Relic overlay list logic (SPEC M6.3b): which relic rows the overlay shows
// for the current fissure tier + search query. Pure — full coverage.

import { OMNIA_TIER } from "../../main/inventory/eeLogPicker";
import type { RelicEntry, RelicView } from "../../shared/api";

export function overlayHeader(tier: string | null): string {
  if (tier === null) return "Relic helper — tier unknown";
  if (tier === OMNIA_TIER) return "Relic helper — Omnia (any tier)";
  return `Relic helper — ${tier} fissure`;
}

/**
 * Still-needed relics only ("what do I still need" is the whole point).
 * A concrete tier narrows to that era; null tier or Omnia shows every era.
 */
export function overlayEntries(
  view: RelicView | null,
  tier: string | null,
  query: string,
): RelicEntry[] {
  if (view === null) return [];
  const q = query.trim().toLowerCase();
  return view.entries.filter((e) => {
    if (e.helps.length === 0) return false;
    if (tier !== null && tier !== OMNIA_TIER && e.tier !== tier) return false;
    if (q === "") return true;
    return (
      e.id.toLowerCase().includes(q) ||
      e.table.toLowerCase().includes(q) ||
      e.helps.some((h) => h.itemName.toLowerCase().includes(q))
    );
  });
}
