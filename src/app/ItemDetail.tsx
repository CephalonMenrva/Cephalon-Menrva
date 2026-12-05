// Item detail popup (SPEC M4.4; popup plan): parts as an icon grid with
// owned marks and farm ⓘ buttons (P2 upgrade: real part icons via the
// wfc-icon cache + a "Blueprint requires" grid with have/needed counts from
// the inventory), plus an ⓘ button per farm target (whole item + each
// unowned part) that expands the top drop locations from the bundled rows.

import { useEffect, useMemo, useState } from "react";
import type { ChecklistEntry, DropRow } from "../../shared/api";
import { iconImgUrl } from "../../main/icons/iconCache";
import { missingParts, ownedPartCount } from "./checklistFilters";
import type { IngredientConsumer } from "./craftingUsage";
import { StageBadge } from "./StageBadge";

function dropRowLine(r: DropRow): string {
  const bits: string[] = [];
  if (r.relicTier) bits.push(`${r.relicTier}${r.relicName ? ` ${r.relicName}` : ""}`);
  if (r.rotation) bits.push(`rot ${r.rotation}`);
  if (r.chance != null) bits.push(`${r.chance}%`);
  const suffix = bits.length > 0 ? ` (${bits.join(", ")})` : "";
  return `${r.place}${suffix}`;
}

/** Round ⓘ button that reveals one target's farm rows (click-to-expand). */
function InfoButton({
  testId,
  label,
  expanded,
  onClick,
}: {
  testId: string;
  label: string;
  expanded: boolean;
  onClick(): void;
}): React.ReactElement {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={`Farm locations for ${label}`}
      aria-expanded={expanded}
      title={`Where to get ${label}`}
      onClick={onClick}
      className={`ml-auto rounded-full border px-2 py-0.5 text-xs ${
        expanded
          ? "border-accent bg-accent/10 text-accent"
          : "border-bg-raised text-muted hover:border-accent hover:text-accent"
      }`}
    >
      i
    </button>
  );
}

/** Icon tile art: cached wfc-icon image when the DB has a path, letter
 *  fallback otherwise (and after a failed fetch — dead CDN, offline). */
function TileIcon({
  icon,
  name,
  letterTestId,
}: {
  icon: string | null;
  name: string;
  letterTestId?: string;
}): React.ReactElement {
  const [imgFailed, setImgFailed] = useState(false);
  if (icon && !imgFailed) {
    return (
      <img
        src={iconImgUrl(icon)}
        alt=""
        loading="lazy"
        onError={() => setImgFailed(true)}
        className="h-10 w-10 object-contain"
      />
    );
  }
  return (
    <span
      aria-hidden
      data-testid={letterTestId}
      className="font-display flex h-10 w-10 items-center justify-center text-xl text-muted"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

interface ItemDetailProps {
  entry: ChecklistEntry;
  /** Weapons consuming this one as a crafting ingredient (M6.8). */
  consumers?: IngredientConsumer[];
  onClose(): void;
  onPin(): void;
  onExclude(): void;
}

export default function ItemDetail({
  entry,
  consumers,
  onClose,
  onPin,
  onExclude,
}: ItemDetailProps): React.ReactElement {
  // Farm targets: the whole item when it can drop/buy as one piece (or is a
  // single blueprint), plus each missing craft part. Mastered -> no queries.
  // Sources are pre-fetched (cheap, local IPC); sections stay collapsed
  // behind their ⓘ button until clicked.
  const targets = useMemo(
    () =>
      entry.stage === "mastered" ? [] : [entry.name, ...missingParts(entry).map((p) => p.name)],
    [entry],
  );
  const [sources, setSources] = useState<Map<string, DropRow[]>>(new Map());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    const api = window.api;
    if (!api || targets.length === 0) return;
    let live = true;
    void Promise.all(
      targets.map(async (name) => [name, await api.getDropSources(name, 3)] as const),
    ).then((pairs) => {
      if (live) setSources(new Map(pairs));
    });
    return () => {
      live = false;
    };
  }, [targets]);

  const toggle = (name: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  const ownedParts = entry.parts.length > 0 ? ownedPartCount(entry) : 0;
  // P2: the foundry recipe list is about planning the build — once the item
  // is mastered there is nothing left to craft, so it hides like the farm
  // sections do.
  const showCraft = entry.stage !== "mastered" && entry.craftRequires.length > 0;

  return (
    <div
      className="rounded-lg border border-accent bg-bg-surface p-4"
      data-testid={`item-detail-${entry.uniqueName}`}
    >
      <div className="flex items-center gap-2">
        <h2 className="font-display text-lg text-primary">{entry.name}</h2>
        <StageBadge stage={entry.stage} />
        {entry.isPrime && (
          <span
            className="rounded border border-accent px-1.5 py-0.5 text-xs text-accent"
            data-testid={`prime-badge-${entry.uniqueName}`}
          >
            Prime
          </span>
        )}
        {entry.parts.length > 0 && (
          <span className="text-xs text-muted" data-testid={`parts-progress-${entry.uniqueName}`}>
            {ownedParts}/{entry.parts.length} parts
          </span>
        )}
        {entry.level > 0 && <span className="text-xs text-muted">level {entry.level}/30</span>}
        {entry.buildPrice != null && (
          <span className="text-xs text-muted">{entry.buildPrice.toLocaleString()} ‡</span>
        )}
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            data-testid={`detail-pin-${entry.uniqueName}`}
            onClick={onPin}
            className={`rounded border px-2 py-1 text-xs ${
              entry.pinned
                ? "border-accent text-accent"
                : "border-bg-raised text-muted hover:text-primary"
            }`}
          >
            {entry.pinned ? "Unpin" : "Pin"}
          </button>
          <button
            type="button"
            data-testid={`detail-exclude-${entry.uniqueName}`}
            onClick={() => {
              onExclude();
              onClose();
            }}
            className="rounded border border-bg-raised px-2 py-1 text-xs text-muted hover:text-primary"
          >
            Exclude
          </button>
          <button
            type="button"
            data-testid={`detail-close-${entry.uniqueName}`}
            onClick={onClose}
            className="rounded border border-bg-raised px-2 py-1 text-xs text-muted hover:text-primary"
          >
            Close
          </button>
        </div>
      </div>

      {entry.parts.length > 0 && (
        <ul
          className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2"
          data-testid={`parts-grid-${entry.uniqueName}`}
        >
          {entry.parts.map((p) => (
            <li
              key={p.uniqueName}
              className="flex flex-col items-center gap-1 rounded-lg border border-bg-raised bg-bg-deep p-2 text-center"
            >
              <TileIcon icon={p.icon} name={p.name} letterTestId={`part-tile-${p.uniqueName}`} />
              <span className="flex items-center gap-1 text-xs leading-tight">
                <span
                  className={p.owned ? "text-accent" : "text-muted"}
                  data-testid={`part-${p.uniqueName}`}
                >
                  {p.owned ? "✔" : "✘"}
                </span>
                <span className={p.owned ? "text-primary" : "text-muted"}>{p.name}</span>
              </span>
              {!p.owned && targets.includes(p.name) && (
                <InfoButton
                  testId={`farm-info-${p.uniqueName}`}
                  label={p.name}
                  expanded={expanded.has(p.name)}
                  onClick={() => toggle(p.name)}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {showCraft && (
        <div className="mt-3" data-testid={`craft-requires-${entry.uniqueName}`}>
          <h3 className="font-display text-xs tracking-wide text-accent">Blueprint requires</h3>
          <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
            {entry.craftRequires.map((r) => {
              const enough = r.have >= r.needed;
              return (
                <li
                  key={r.uniqueName}
                  className="flex flex-col items-center gap-1 rounded-lg border border-bg-raised bg-bg-deep p-2 text-center"
                  data-testid={`craft-${r.uniqueName}`}
                  title={`${r.have} owned, ${r.needed} needed`}
                >
                  <TileIcon icon={r.icon} name={r.name} />
                  <span className="text-xs leading-tight text-muted">{r.name}</span>
                  <span
                    className={`font-display text-xs font-bold ${
                      enough ? "text-success" : "text-warning"
                    }`}
                    data-testid={`craft-count-${r.uniqueName}`}
                  >
                    {r.have}/{r.needed}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {consumers && consumers.length > 0 && (
        <div className="mt-3" data-testid={`crafting-usage-${entry.uniqueName}`}>
          <h3 className="font-display text-xs tracking-wide text-accent">
            Used as crafting ingredient
          </h3>
          <ul className="mt-1 space-y-0.5">
            {consumers.map((c) => (
              <li key={c.uniqueName} className="flex items-center gap-2 text-sm">
                <span
                  aria-hidden
                  className={c.stage === "mastered" ? "text-accent" : "font-bold text-warning"}
                >
                  {c.stage === "mastered" ? "✔" : "!"}
                </span>
                <span className={c.stage === "mastered" ? "text-muted" : "text-primary"}>
                  {c.name}
                </span>
                <StageBadge stage={c.stage} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {targets.length > 0 && (
        <div className="mt-3 flex items-center gap-2 text-sm">
          <span className="text-muted">Blueprint / whole item</span>
          <InfoButton
            testId={`farm-info-item-${entry.uniqueName}`}
            label={entry.name}
            expanded={expanded.has(entry.name)}
            onClick={() => toggle(entry.name)}
          />
        </div>
      )}

      {targets
        .filter((name) => expanded.has(name))
        .map((name) => {
          const rows = sources.get(name);
          return (
            <div key={name} className="mt-3" data-testid={`farm-${name}`}>
              <h3 className="font-display text-xs tracking-wide text-accent">
                Where to farm — {name}
              </h3>
              {rows && rows.length > 0 ? (
                <ol className="mt-1 list-decimal pl-5 text-sm text-muted">
                  {rows.map((r, i) => (
                    <li key={`${r.place}-${i}`}>{dropRowLine(r)}</li>
                  ))}
                </ol>
              ) : (
                <p className="mt-1 text-sm text-muted">
                  No drop data — this item is usually bought or traded.
                </p>
              )}
            </div>
          );
        })}
    </div>
  );
}
