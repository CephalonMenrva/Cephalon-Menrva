// 2026-12-26 (Settings copy cleanup): long explanations that used to be
// standalone paragraphs (overlay drag/EE.log notes, background-runner
// lifecycle, pinned-items meaning) now hide behind a small ⓘ button that
// reveals the text on hover — and on keyboard focus, so the hints stay
// reachable without a mouse. State-driven (not CSS-only) so tests can
// assert the reveal, and the tooltip text stays in the DOM for its lifetime.

import { useState } from "react";

interface InfoHintProps {
  /** Accessible name for the ⓘ button, e.g. "About run in background". */
  label: string;
  /** The text revealed on hover/focus. */
  text: string;
  testId: string;
}

export default function InfoHint({ label, text, testId }: InfoHintProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex align-middle">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        data-testid={testId}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="text-muted hover:text-accent focus-visible:text-accent"
      >
        ⓘ
      </button>
      {open && (
        <span
          role="tooltip"
          data-testid={`${testId}-tooltip`}
          className="absolute left-1/2 top-full z-10 mt-1 w-72 -translate-x-1/2 rounded-lg border border-bg-raised bg-bg-surface p-2 text-xs text-muted"
        >
          {text}
        </span>
      )}
    </span>
  );
}
