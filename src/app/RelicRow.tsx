// One row of the relic list (SPEC M6.1c; popup plan): tier-colored table id,
// owned-state counts (E1·I3), and the still-needed rewards this relic can
// yield. When `onSelect` is given the whole row opens the detail popup.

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

interface RelicRowProps {
  entry: RelicEntry;
  onSelect?(): void;
}

export default function RelicRow({ entry, onSelect }: RelicRowProps): React.ReactElement {
  const counts = Object.entries(entry.own.states)
    .filter(([, n]) => n > 0)
    .map(([state, n]) => `${STATE_LETTER[state] ?? "?"}${n}`)
    .join(" · ");
  const shown = entry.helps.slice(0, MAX_HELPS);
  const more = entry.helps.length - shown.length;

  const content = (
    <>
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
    </>
  );

  const cls = "flex items-center gap-3 border-b border-bg-raised/40 py-2";
  if (onSelect) {
    return (
      <button
        type="button"
        data-testid={`relic-${entry.id}`}
        onClick={onSelect}
        className={`${cls} w-full text-left hover:bg-bg-surface`}
      >
        {content}
      </button>
    );
  }
  return (
    <div data-testid={`relic-${entry.id}`} className={cls}>
      {content}
    </div>
  );
}
