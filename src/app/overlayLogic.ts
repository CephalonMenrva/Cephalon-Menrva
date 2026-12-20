// Relic overlay list logic (SPEC M6.3b): which relic rows the overlay shows
// for the current fissure tier + search query. Pure — full coverage.

import { OMNIA_TIER } from "../../main/inventory/eeLogPicker";
import type { RelicOverlayFilter } from "../../shared/api";
import type { RelicEntry, RelicView } from "../../shared/api";

export function overlayHeader(tier: string | null): string {
  if (tier === null) return "Relic helper — tier unknown";
  if (tier === OMNIA_TIER) return "Relic helper — Omnia (any tier)";
  return `Relic helper — ${tier} fissure`;
}

/**
 * Relics the overlay lists (2026-12-20 fixes):
 * - still-needed only ("what do I still need" is the whole point);
 * - owned only — the in-game picker offers relics from the inventory, so
 *   tables the account does not own are noise there;
 * - the current fissure tier narrows to that era; null/Omnia shows all;
 * - the search query matches relic id, table id and reward names;
 * - the filter setting: "pinned" keeps only relics tied to pinned items,
 *   "pinned-first" keeps everything but sorts those to the top (stable, so
 *   the engine order survives inside each group).
 */
export function overlayEntries(
  view: RelicView | null,
  tier: string | null,
  query: string,
  filter: RelicOverlayFilter = "all",
): RelicEntry[] {
  if (view === null) return [];
  const q = query.trim().toLowerCase();
  const kept = view.entries.filter((e) => {
    if (e.helps.length === 0) return false;
    if (!e.own.anyOwned) return false;
    if (tier !== null && tier !== OMNIA_TIER && e.tier !== tier) return false;
    if (filter === "pinned" && !e.pinnedRelated) return false;
    if (q === "") return true;
    return (
      e.id.toLowerCase().includes(q) ||
      e.table.toLowerCase().includes(q) ||
      e.helps.some((h) => h.itemName.toLowerCase().includes(q))
    );
  });
  if (filter === "pinned-first") {
    return [...kept].sort((a, b) => Number(b.pinnedRelated) - Number(a.pinnedRelated));
  }
  return kept;
}
