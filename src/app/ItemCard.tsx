// Checklist grid card (UI plan M6.5b): icon tile + stage line + rank bar,
// WFHelper-style (docs/uiGridPlan.md §3.1). Same test IDs as ChecklistRow so the
// view tests survive the list -> grid switch.

import { useState } from "react";
import type { ChecklistEntry } from "../../shared/api";
import { iconImgUrl } from "../../main/icons/iconCache";
import { ownedPartCount } from "./checklistFilters";
import type { IngredientConsumer } from "./craftingUsage";
import { PartsText, StageBadge } from "./StageBadge";
import completedIcon from "../assets/IconNormalCompleted.png";

// Mirrors main/completion (level 30 = mastered).
const MASTERY_LEVEL = 30;

/** WFHelper shows the corner stat only where it says something:
 * multi-part partials show parts owned; built-but-unmastered show the level. */
export function cardCornerText(entry: ChecklistEntry): string | null {
  if (entry.stage === "partial" && entry.parts.length > 0) {
    return `${ownedPartCount(entry)}/${entry.parts.length}`;
  }
  if (entry.level > 0 && entry.stage !== "mastered") return String(entry.level);
  return null;
}

/** Optional stage color-coding ring (Settings -> "Item status rings"):
 * green = mastered, yellow = blueprint/parts owned but not finished,
 * red = blueprint still missing. The color-blind palette swaps green -> blue
 * and red -> orange (yellow is unaffected by red-green color blindness). */
export function stageRingClass(stage: ChecklistEntry["stage"], colorBlind = false): string {
  if (stage === "mastered") return colorBlind ? "ring-2 ring-info" : "ring-2 ring-success";
  if (stage === "missing") return colorBlind ? "ring-2 ring-orange" : "ring-2 ring-danger";
  return "ring-2 ring-warning"; // partial | built
}

interface ItemCardProps {
  entry: ChecklistEntry;
  testPrefix: string;
  selected: boolean;
  /** Stage color ring around the card (AppSettings.gridRings). */
  showRings?: boolean;
  /** Blue/orange instead of green/red (AppSettings.colorBlindRings). */
  colorBlind?: boolean;
  /** Weapons consuming this one as a crafting ingredient (M6.8). */
  consumers?: IngredientConsumer[];
  onSelect(): void;
  onPin(): void;
}

export default function ItemCard({
  entry,
  testPrefix,
  selected,
  showRings,
  colorBlind,
  consumers,
  onSelect,
  onPin,
}: ItemCardProps): React.ReactElement {
  const [imgFailed, setImgFailed] = useState(false);
  const parts = PartsText(entry);
  const corner = cardCornerText(entry);
  // M6.8: the "!" warns only while a consumer is still unmastered; once all
  // consuming weapons are mastered the ingredient is safe to use up.
  const blockingConsumers = (consumers ?? []).filter((c) => c.stage !== "mastered");
  const rankPct =
    entry.stage === "mastered" ? 100 : Math.min(100, (entry.level / MASTERY_LEVEL) * 100);
  const border = selected
    ? "border-accent bg-bg-raised"
    : entry.stage === "mastered"
      ? "border-accent/40 bg-bg-surface"
      : "border-bg-raised bg-bg-surface";
  return (
    <div
      data-testid={`${testPrefix}-${entry.uniqueName}`}
      data-stage={entry.stage}
      className={`relative flex h-full flex-col overflow-hidden rounded-lg border ${border} ${
        entry.stage === "missing" ? "opacity-60" : ""
      } ${showRings ? stageRingClass(entry.stage, colorBlind) : ""}`}
    >
      <button
        type="button"
        data-testid={`select-${entry.uniqueName}`}
        onClick={onSelect}
        className="flex flex-1 flex-col text-left"
      >
        <div className="relative flex h-24 items-center justify-center border-b border-bg-raised bg-bg-deep p-2">
          {/* Truthy check: entries may omit `icon` entirely (fixtures) as well as
              carry an explicit null (DB items PEP has no art for). */}
          {entry.icon && !imgFailed ? (
            <img
              src={iconImgUrl(entry.icon)}
              alt=""
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <span
              aria-hidden
              data-testid={`tile-${entry.uniqueName}`}
              className="font-display text-3xl text-muted"
            >
              {entry.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          {corner && (
            <span
              data-testid={`corner-${entry.uniqueName}`}
              className="absolute right-1.5 bottom-1 font-display text-sm font-bold text-primary"
            >
              {corner}
            </span>
          )}
          {/* M6.8 crafting-ingredient warning: this weapon is consumed when
              building another weapon that is not mastered yet. Bottom-left,
              clear of the mastered icon (top-left), pin (top-right) and
              corner stat (bottom-right). */}
          {blockingConsumers.length > 0 && (
            <span
              data-testid={`crafting-warn-${entry.uniqueName}`}
              title={`Consumed when crafting: ${blockingConsumers
                .map((c) => c.name)
                .join(", ")} — the warning clears once ${
                blockingConsumers.length === 1 ? "it is" : "they are"
              } mastered`}
              className="absolute bottom-1 left-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-warning text-[10px] font-bold text-bg-deep"
            >
              !
            </span>
          )}
          {/* Non-colour mastery cue (DE completion art), top-left so it never
              collides with the pin button or the corner stat. Always shown —
              readable without the status rings or with any ring palette. */}
          {entry.stage === "mastered" && (
            <img
              src={completedIcon}
              alt="Mastered"
              title="Mastered"
              data-testid={`mastered-${entry.uniqueName}`}
              className="absolute top-1.5 left-1.5 h-5 w-5"
            />
          )}
        </div>
        <div className="flex flex-col gap-1 p-2">
          <span className="truncate font-display text-sm font-semibold text-primary">
            {entry.name}
          </span>
          <span className="flex items-center gap-1.5">
            <StageBadge stage={entry.stage} />
            {parts && <span className="text-xs text-muted">{parts}</span>}
          </span>
          <span
            data-testid={`rank-${entry.uniqueName}`}
            className="h-1 w-full overflow-hidden rounded-full bg-bg-raised"
          >
            <span
              className={`block h-full rounded-full ${
                entry.stage === "mastered" ? "bg-success" : "bg-accent"
              }`}
              style={{ width: `${rankPct}%` }}
            />
          </span>
        </div>
      </button>
      <button
        type="button"
        data-testid={`pin-${entry.uniqueName}`}
        onClick={onPin}
        aria-pressed={entry.pinned}
        title={entry.pinned ? "Unpin target" : "Pin target"}
        className={`absolute top-1.5 right-1.5 rounded border px-1.5 py-0.5 text-xs ${
          entry.pinned
            ? "border-accent text-accent"
            : "border-bg-raised text-muted hover:text-accent"
        }`}
      >
        {entry.pinned ? "★" : "☆"}
      </button>
    </div>
  );
}
