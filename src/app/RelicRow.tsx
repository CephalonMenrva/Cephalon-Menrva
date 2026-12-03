// One row of the relic grid (SPEC M6.1c): tier-colored table id, owned-state
// counts (E/I/F/R), and the still-needed rewards this relic can yield.

import type { RelicEntry } from "../../shared/api";

const TIER_CLASS: Record<string, string> = {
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

const MAX_HELPS = 3;

export default function RelicRow({ entry }: { entry: RelicEntry }): React.ReactElement {
  const counts = Object.entries(entry.own.states)
    .filter(([, n]) => n > 0)
    .map(([state, n]) => `${STATE_LETTER[state] ?? "?"}${n}`)
    .join(" · ");
  const shown = entry.helps.slice(0, MAX_HELPS);
  const more = entry.helps.length - shown.length;

  return (
    <div
      data-testid={`relic-${entry.id}`}
      className="flex items-center gap-3 border-b border-bg-raised/40 py-2"
    >
      <span
        className={`font-display w-24 shrink-0 rounded border px-2 py-0.5 text-center text-sm ${
          TIER_CLASS[entry.tier] ?? "border-bg-raised text-muted"
        }`}
      >
        {entry.id}
      </span>
      <span className="w-24 shrink-0 text-xs text-muted" data-testid={`relic-own-${entry.id}`}>
        {entry.own.anyOwned ? counts : "not owned"}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm">
        {entry.helps.length > 0 ? (
          <span data-testid={`relic-helps-${entry.id}`}>
            {shown.map((h) => h.itemName).join(", ")}
            {more > 0 && <span className="text-muted"> +{more} more</span>}
          </span>
        ) : (
          <span className="text-muted">nothing still needed</span>
        )}
      </span>
    </div>
  );
}
