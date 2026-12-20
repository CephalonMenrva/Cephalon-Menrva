// One row of the relic list (SPEC M6.1c; popup plan): tier-colored table id,
// owned-state counts (E1·I3), and the still-needed rewards this relic can
// yield. Used by the relic-picker overlay; the main view uses grid tiles.

import type { RelicEntry } from "../../shared/api";
import RelicArt from "./RelicArt";
import { ownCountText, TIER_CLASS } from "./relicTiers";

const MAX_HELPS = 3;

interface RelicRowProps {
  entry: RelicEntry;
}

export default function RelicRow({ entry }: RelicRowProps): React.ReactElement {
  const counts = ownCountText(entry.own);
  const shown = entry.helps.slice(0, MAX_HELPS);
  const more = entry.helps.length - shown.length;

  const content = (
    <>
      {entry.icon !== null && (
        <RelicArt icon={entry.icon} className="h-6 w-6 shrink-0 object-contain">
          <span aria-hidden />
        </RelicArt>
      )}
      <span
        className={`font-display w-24 shrink-0 rounded border px-2 py-0.5 text-center text-sm ${
          TIER_CLASS[entry.tier] ?? "border-bg-raised text-muted"
        }`}
      >
        {entry.id}
      </span>
      <span className="w-16 shrink-0 text-xs text-muted" data-testid={`relic-own-${entry.id}`}>
        {entry.own.anyOwned ? counts : "not owned"}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm">
        {entry.helps.length > 0 ? (
          <span
            data-testid={`relic-helps-${entry.id}`}
            title={entry.helps.map((h) => h.itemName).join(", ")} // full list on hover
          >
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
  return (
    <div data-testid={`relic-${entry.id}`} className={cls}>
      {content}
    </div>
  );
}
