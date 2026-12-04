// Shared relic presentation helpers (SPEC M6.1c): tier colors used by the
// view header, the overlay rows (RelicRow) and the grid tiles (RelicTile),
// plus the compact owned-state counter ("E1 · I3").

import type { RelicEntry } from "../../shared/api";

export const TIER_TEXT: Record<string, string> = {
  Lith: "text-relic-lith",
  Meso: "text-relic-meso",
  Neo: "text-relic-neo",
  Axi: "text-relic-axi",
  Requiem: "text-relic-requiem",
  Vanguard: "text-relic-vanguard",
};

export const TIER_CLASS: Record<string, string> = {
  Lith: "text-relic-lith border-relic-lith",
  Meso: "text-relic-meso border-relic-meso",
  Neo: "text-relic-neo border-relic-neo",
  Axi: "text-relic-axi border-relic-axi",
  Requiem: "text-relic-requiem border-relic-requiem",
  Vanguard: "text-relic-vanguard border-relic-vanguard",
};

/** Exceptional/Intact/Flawless/Radiant -> compact E1·I3 counters. */
const STATE_LETTER: Record<string, string> = {
  Exceptional: "E",
  Intact: "I",
  Flawless: "F",
  Radiant: "R",
};

export function ownCountText(own: RelicEntry["own"]): string {
  return Object.entries(own.states)
    .filter(([, n]) => n > 0)
    .map(([state, n]) => `${STATE_LETTER[state] ?? "?"}${n}`)
    .join(" · ");
}
