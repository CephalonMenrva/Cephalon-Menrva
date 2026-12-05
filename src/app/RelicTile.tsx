// One relic grid tile (relic-grid stage): WFHelper-style card like ItemCard.
// Art is the relic's DE icon (best-owned quality); relics without art fall
// back to the table id in the tier's color. Corner badge = rewards still
// needed; the footer shows owned copies and the (clamped) needed-reward
// names. Click opens the relic popup.

import type { RelicEntry } from "../../shared/api";
import RelicArt from "./RelicArt";
import { ownCountText, TIER_CLASS, TIER_TEXT } from "./relicTiers";

const MAX_HELPS = 3; // same truncation as RelicRow so view tests survive the switch

interface RelicTileProps {
  entry: RelicEntry;
  selected: boolean;
  onSelect(): void;
}

export default function RelicTile({
  entry,
  selected,
  onSelect,
}: RelicTileProps): React.ReactElement {
  const tierClass = TIER_CLASS[entry.tier] ?? "text-muted border-bg-raised";
  const shown = entry.helps.slice(0, MAX_HELPS);
  const more = entry.helps.length - shown.length;
  const border = selected
    ? "border-accent bg-bg-raised"
    : entry.own.anyOwned
      ? "border-accent/40 bg-bg-surface"
      : "border-bg-raised bg-bg-surface";
  const dim = !entry.own.anyOwned && entry.helps.length === 0;
  return (
    <button
      type="button"
      data-testid={`relic-${entry.id}`}
      data-tier={entry.tier}
      onClick={onSelect}
      className={`relative flex h-full flex-col overflow-hidden rounded-lg border text-left ${border} ${
        dim ? "opacity-60" : ""
      }`}
    >
      <div className="relative flex h-24 shrink-0 items-center justify-center border-b border-bg-raised bg-bg-deep">
        <span
          className={`font-display absolute top-1 left-2 text-xs ${TIER_TEXT[entry.tier] ?? "text-muted"}`}
        >
          {entry.tier}
        </span>
        <span data-testid={`relic-tile-${entry.id}`} className="flex items-center justify-center">
          <RelicArt icon={entry.icon} className="h-20 w-20 object-contain">
            <span
              aria-hidden
              className={`font-display text-4xl font-bold ${tierClass.split(" ")[0]}`}
            >
              {entry.table}
            </span>
          </RelicArt>
        </span>
        {entry.helps.length > 0 && (
          <span
            data-testid={`relic-needed-${entry.id}`}
            className="font-display absolute right-1.5 bottom-1 text-sm font-bold text-accent"
          >
            {entry.helps.length}
          </span>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1 p-2">
        <span className="truncate font-display text-sm font-semibold text-primary">{entry.id}</span>
        <span className="text-xs text-muted" data-testid={`relic-own-${entry.id}`}>
          {entry.own.anyOwned ? ownCountText(entry.own) : "not owned"}
        </span>
        <span className="line-clamp-2 text-xs">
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
    </button>
  );
}
