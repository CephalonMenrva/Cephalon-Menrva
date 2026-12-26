// 2026-12-26 (featuresToAdd: "guide on what the color rings mean"): compact
// legend explaining the stage-ring colors on checklist cards. The swatches
// reuse stageRingClass so the legend can never drift from the real card
// rings. Rendered on the checklist views (whenever rings are on) and twice
// in Settings — once per palette — so the color-blind option is discoverable.

import { stageRingClass } from "./ItemCard";

const STAGES = [
  { stage: "mastered", label: "Mastered" },
  { stage: "partial", label: "Blueprint or parts owned" },
  { stage: "missing", label: "Blueprint missing" },
] as const;

interface RingLegendProps {
  /** Color-blind palette: blue = mastered, orange = missing (yellow stays). */
  colorBlind?: boolean;
  testId?: string;
  className?: string;
}

export default function RingLegend({
  colorBlind = false,
  testId,
  className = "",
}: RingLegendProps): React.ReactElement {
  return (
    <p
      className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted ${className}`}
      data-testid={testId}
    >
      {STAGES.map(({ stage, label }) => (
        <span key={stage} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className={`h-3 w-3 shrink-0 rounded-sm bg-bg-raised ${stageRingClass(stage, colorBlind)}`}
          />
          {label}
        </span>
      ))}
    </p>
  );
}
