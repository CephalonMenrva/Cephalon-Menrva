// 2026-12-26 (featuresToAdd: "any button that is just on or off should be a
// toggle"): a real switch control for binary settings — sliding knob plus the
// On/Off state text. role="switch"/aria-checked stay wired to the settings
// patch handlers; the state text lives inside the button so screen readers
// and the existing textContent assertions keep working. The visible label
// (what the switch controls) is rendered by the caller next to it.

interface ToggleSwitchProps {
  testId: string;
  /** Accessible name, e.g. "Run in background". */
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange(next: boolean): void;
}

export default function ToggleSwitch({
  testId,
  label,
  checked,
  disabled = false,
  onChange,
}: ToggleSwitchProps): React.ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-sm disabled:opacity-50"
    >
      <span
        aria-hidden
        className={`relative inline-block h-6 w-11 shrink-0 rounded-full border transition-colors ${
          checked ? "border-accent bg-accent/25" : "border-bg-raised bg-bg-raised"
        }`}
      >
        <span
          className={`absolute left-0 top-1 h-4 w-4 rounded-full transition-transform ${
            checked ? "translate-x-6 bg-accent" : "translate-x-1 bg-muted"
          }`}
        />
      </span>
      <span className={checked ? "text-accent" : "text-muted"}>{checked ? "On" : "Off"}</span>
    </button>
  );
}
