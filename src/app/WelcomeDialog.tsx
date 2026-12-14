// First-run welcome gate (post-v0.4.0 polish): a fresh install asks the two
// things it cannot decide for itself — memory-scan consent (same DE ToS note
// as the Settings gate) and the color-blind ring palette — then records
// `welcomeAsked` so the popup never interrupts again. "Get started" commits
// both picks in one patch; every other exit (Skip button, backdrop, Escape)
// just records the popup as seen — both stay changeable in Settings.

import { useState } from "react";
import type { AppSettings } from "../../shared/api";
import Modal from "./Modal";

interface WelcomeDialogProps {
  /** Current settings; the radio picks seed from scanConsent/colorBlindRings. */
  settings: AppSettings;
  /** App persists the patch via setSettings; the gate closes on welcomeAsked. */
  onDone(patch: Partial<AppSettings>): void;
}

/** Radiogroup option styling, shared by both questions (matches Settings). */
function optionClass(selected: boolean): string {
  return `rounded-lg border px-3 py-2 text-sm ${
    selected ? "border-accent text-accent" : "border-bg-raised text-muted hover:text-primary"
  }`;
}

export default function WelcomeDialog({
  settings,
  onDone,
}: WelcomeDialogProps): React.ReactElement {
  const [allowScan, setAllowScan] = useState(settings.scanConsent);
  const [colorBlind, setColorBlind] = useState(settings.colorBlindRings);

  // Every exit path records the popup as answered; "Get started" additionally
  // commits the two picks.
  const finish = (patch: Partial<AppSettings> = {}): void => {
    onDone({ ...patch, welcomeAsked: true });
  };

  return (
    <Modal testId="welcome-dialog" onClose={() => finish()}>
      <div className="rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">
          Welcome to Cephalon Menrva
        </h2>
        <p className="mt-2 text-sm text-muted">
          Two quick questions — both stay changeable in Settings.
        </p>

        <div className="mt-3 rounded-lg border border-bg-raised bg-bg-base p-3">
          <h3 className="font-display text-sm text-primary">
            May Menrva read Warframe&apos;s memory?
          </h3>
          <p className="mt-1 text-xs text-muted" data-testid="welcome-scan-note">
            Reading game memory may conflict with DE&apos;s End User License Agreement. Menrva only
            reads the session auth string already present in memory, never writes to the game. Use
            at your own risk. Allowing it unlocks &ldquo;Refresh from game&rdquo; and auto-refresh.
          </p>
          <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Memory scan permission">
            <button
              type="button"
              role="radio"
              aria-checked={allowScan}
              data-testid="welcome-scan-allow"
              onClick={() => setAllowScan(true)}
              className={optionClass(allowScan)}
            >
              Allow memory scan
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!allowScan}
              data-testid="welcome-scan-decline"
              onClick={() => setAllowScan(false)}
              className={optionClass(!allowScan)}
            >
              Not now
            </button>
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-bg-raised bg-bg-base p-3">
          <h3 className="font-display text-sm text-primary">Use the color-blind palette?</h3>
          <p className="mt-1 text-xs text-muted" data-testid="welcome-colorblind-note">
            Status rings mark items green / yellow / red. The color-blind palette swaps green for
            blue and red for orange.
          </p>
          <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Color-blind palette">
            <button
              type="button"
              role="radio"
              aria-checked={colorBlind}
              data-testid="welcome-colorblind-on"
              onClick={() => setColorBlind(true)}
              className={optionClass(colorBlind)}
            >
              Enable
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={!colorBlind}
              data-testid="welcome-colorblind-off"
              onClick={() => setColorBlind(false)}
              className={optionClass(!colorBlind)}
            >
              Keep standard
            </button>
          </div>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            data-testid="welcome-skip"
            onClick={() => finish()}
            className="rounded-lg border border-bg-raised px-3 py-2 text-sm text-muted hover:text-primary"
          >
            Skip for now
          </button>
          <button
            type="button"
            data-testid="welcome-done"
            onClick={() => finish({ scanConsent: allowScan, colorBlindRings: colorBlind })}
            className="rounded-lg border border-accent bg-accent px-3 py-2 text-sm text-bg-base"
          >
            Get started
          </button>
        </div>
      </div>
    </Modal>
  );
}
