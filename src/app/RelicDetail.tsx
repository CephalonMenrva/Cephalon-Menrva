// Relic detail popup (popup plan): tier badge, owned Exceptional/Intact/
// Flawless/Radiant counts, the rewards still needed from this relic, and an
// ⓘ button that expands the missions where the relic itself drops. Those
// rows come from the drop index under "<Tier> <table> Relic" — relics that
// are vaulted simply have no rows.

import { useState } from "react";
import type { DropRow, RelicEntry } from "../../shared/api";
import RelicArt from "./RelicArt";

const TIER_TEXT: Record<string, string> = {
  Lith: "text-relic-lith border-relic-lith",
  Meso: "text-relic-meso border-relic-meso",
  Neo: "text-relic-neo border-relic-neo",
  Axi: "text-relic-axi border-relic-axi",
  Requiem: "text-relic-requiem border-relic-requiem",
  Vanguard: "text-relic-vanguard border-relic-vanguard",
};

const STATE_ORDER: { state: string; letter: string }[] = [
  { state: "Exceptional", letter: "E" },
  { state: "Intact", letter: "I" },
  { state: "Flawless", letter: "F" },
  { state: "Radiant", letter: "R" },
];

const MAX_LOCATIONS = 8;

function locationLine(r: DropRow): string {
  const bits = [r.gameMode ?? "Mission", r.place];
  if (r.rotation) bits.push(`Rotation ${r.rotation}`);
  if (r.chance != null) bits.push(`${r.chance}%`);
  return bits.join(" · ");
}

export default function RelicDetail({
  entry,
  onClose,
}: {
  entry: RelicEntry;
  onClose(): void;
}): React.ReactElement {
  // Locations are fetched lazily on the first ⓘ click: cheap (local IPC) and
  // it lets the "Loading…" branch actually show for one frame.
  const [locations, setLocations] = useState<DropRow[] | null>(null);
  const [showLocations, setShowLocations] = useState(false);

  const toggleLocations = () => {
    setShowLocations((v) => !v);
    const api = window.api;
    if (locations === null && api) {
      void api.getDropSources(`${entry.id} Relic`, MAX_LOCATIONS).then(setLocations);
    }
  };

  return (
    <div
      className="rounded-lg border border-accent bg-bg-surface p-4"
      data-testid={`relic-detail-${entry.id}`}
    >
      <div className="flex items-center gap-2">
        {entry.icon !== null && (
          <RelicArt icon={entry.icon} className="h-10 w-10 shrink-0 object-contain">
            <span aria-hidden />
          </RelicArt>
        )}
        <span
          className={`font-display rounded border px-2 py-0.5 text-lg ${
            TIER_TEXT[entry.tier] ?? "border-bg-raised text-muted"
          }`}
        >
          {entry.id}
        </span>
        <span className="text-sm text-muted" data-testid={`relic-detail-own-${entry.id}`}>
          {entry.own.anyOwned
            ? STATE_ORDER.filter((s) => (entry.own.states[s.state] ?? 0) > 0)
                .map((s) => `${s.letter} ${entry.own.states[s.state]}`)
                .join(" · ")
            : "not owned"}
        </span>
        <button
          type="button"
          data-testid={`relic-info-${entry.id}`}
          aria-label={`Mission locations for ${entry.id}`}
          aria-expanded={showLocations}
          title="Where this relic drops"
          onClick={toggleLocations}
          className={`ml-auto rounded-full border px-2 py-0.5 text-xs ${
            showLocations
              ? "border-accent bg-accent/10 text-accent"
              : "border-bg-raised text-muted hover:border-accent hover:text-accent"
          }`}
        >
          i
        </button>
        <button
          type="button"
          data-testid={`relic-detail-close-${entry.id}`}
          onClick={onClose}
          className="rounded border border-bg-raised px-2 py-1 text-xs text-muted hover:text-primary"
        >
          Close
        </button>
      </div>

      <h3 className="mt-3 font-display text-xs tracking-wide text-accent">
        Still needed from this relic
      </h3>
      {entry.helps.length > 0 ? (
        <ul className="mt-1 space-y-1 text-sm" data-testid={`relic-detail-helps-${entry.id}`}>
          {entry.helps.map((h) => (
            <li key={h.key} className="flex items-center gap-2">
              <span className="text-primary">{h.itemName}</span>
              <span className="text-xs text-muted">
                {[h.rarity, h.chance != null ? `${h.chance}% (Intact)` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted">Nothing you still need drops from this relic.</p>
      )}

      {showLocations && (
        <div className="mt-3" data-testid={`relic-farm-${entry.id}`}>
          <h3 className="font-display text-xs tracking-wide text-accent">
            Where to find {entry.id}
          </h3>
          {locations === null ? (
            <p className="mt-1 text-sm text-muted">Loading locations…</p>
          ) : locations.length > 0 ? (
            <ol className="mt-1 list-decimal pl-5 text-sm text-muted">
              {locations.map((r, i) => (
                <li key={`${r.place}-${r.rotation ?? ""}-${i}`}>{locationLine(r)}</li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-sm text-muted">
              Not currently dropping from any mission — this relic is vaulted.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
