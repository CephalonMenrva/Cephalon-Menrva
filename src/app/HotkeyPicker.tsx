// Settings -> Relic helper overlay: the toggle-hotkey picker (2026-12-25).
// The old fixed Ctrl+Shift+Space clashed with Warframe's own keybinds, so
// the combo is user-settable: one preset (Ctrl+Alt+Space) plus a recorder
// for custom combos. main validates and registers before persisting, and
// reports back whether the combo was accepted ("taken" keeps the old one).

import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_OVERLAY_HOTKEY,
  describeHotkey,
  isValidHotkey,
  type OverlayHotkeyResult,
} from "../../shared/hotkey";
import { buildHotkey } from "./hotkeyCapture";

export interface HotkeyPickerProps {
  /** Currently stored accelerator (settings.overlayHotkey). */
  value: string;
  disabled: boolean;
  /** Validate + register in main; persists only on success. */
  onSet: (combo: string) => Promise<OverlayHotkeyResult>;
}

const CHIP = "rounded-lg border px-3 py-2 text-sm";

export default function HotkeyPicker({
  value,
  disabled,
  onSet,
}: HotkeyPickerProps): React.ReactElement {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const customRef = useRef<HTMLButtonElement>(null);

  // Recording starts with focus on the button so keydowns land there.
  useEffect(() => {
    if (recording) customRef.current?.focus();
  }, [recording]);

  const commit = async (combo: string): Promise<void> => {
    const result = await onSet(combo);
    if (result.ok) {
      setRecording(false);
      setError(null);
    } else {
      setError(
        result.reason === "taken"
          ? `${describeHotkey(combo)} is already used by another app — try another combo.`
          : `${describeHotkey(combo)} isn't a supported combo.`,
      );
    }
  };

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLButtonElement>): Promise<void> => {
    // Keep every key inside the recorder: Esc cancels, the rest is captured
    // (preventDefault also stops Space/Enter from re-activating the button).
    e.preventDefault();
    if (e.key === "Escape") {
      setRecording(false);
      setError(null);
      return;
    }
    const combo = buildHotkey(e);
    if (combo === null) return; // bare modifier or unsupported key: keep waiting
    if (!isValidHotkey(combo)) {
      setError("Include Ctrl, Alt or Win — Shift alone fires while typing everywhere.");
      return;
    }
    await commit(combo);
  };

  const isDefault = value === DEFAULT_OVERLAY_HOTKEY;

  return (
    <div className="mt-3" data-testid="hotkey-picker">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="overlay-hotkey-default"
          disabled={disabled}
          onClick={() => {
            setError(null);
            void commit(DEFAULT_OVERLAY_HOTKEY);
          }}
          className={`${CHIP} ${
            isDefault
              ? "border-accent text-accent"
              : "border-bg-raised text-muted hover:text-primary"
          } disabled:opacity-50`}
        >
          {describeHotkey(DEFAULT_OVERLAY_HOTKEY)}
        </button>
        <button
          type="button"
          ref={customRef}
          data-testid="overlay-hotkey-custom"
          disabled={disabled}
          onClick={() => {
            setError(null);
            setRecording(true);
          }}
          onKeyDown={(e) => void handleKeyDown(e)}
          // Clicking away ends the capture; Esc (above) is the explicit cancel.
          onBlur={() => setRecording(false)}
          className={`${CHIP} ${
            recording
              ? "border-accent text-accent"
              : !isDefault
                ? "border-accent text-accent"
                : "border-bg-raised text-muted hover:text-primary"
          } disabled:opacity-50`}
        >
          {recording
            ? "Press keys… (Esc cancels)"
            : isDefault
              ? "Custom…"
              : `Custom: ${describeHotkey(value)}`}
        </button>
      </div>
      {error && (
        <p role="alert" data-testid="overlay-hotkey-error" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
      <p className="mt-1 text-xs text-muted">
        {recording
          ? "Press a combo with Ctrl, Alt or Win plus a letter, number, F1–F12, Space, Enter, arrows or Home/End/Page keys."
          : `Press ${describeHotkey(value)} in game to show or hide the panel instantly.`}
      </p>
    </div>
  );
}
