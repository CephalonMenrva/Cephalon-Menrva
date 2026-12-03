import { useState } from "react";
import { THEME_LABELS, THEME_NAMES, type ThemeName } from "../config/themes";
import { applyTheme, getStoredTheme, saveTheme } from "../lib/theme";

const THEME_UI: { name: ThemeName; label: string }[] = THEME_NAMES.map((name) => ({
  name,
  label: THEME_LABELS[name],
}));

export default function SettingsView(): React.ReactElement {
  const [theme, setTheme] = useState<ThemeName>(() => getStoredTheme());

  const pickTheme = (next: ThemeName): void => {
    setTheme(next);
    saveTheme(next);
    applyTheme(next);
  };

  return (
    <section>
      <h1 className="font-display text-2xl text-primary">Settings</h1>

      <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">Appearance — theme</h2>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Theme">
          {THEME_UI.map((t) => (
            <button
              key={t.name}
              role="radio"
              aria-checked={theme === t.name}
              data-testid={`theme-${t.name}`}
              onClick={() => pickTheme(t.name)}
              className={`rounded-lg border px-3 py-2 text-sm ${
                theme === t.name
                  ? "border-accent text-accent"
                  : "border-bg-raised text-muted hover:text-primary"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-4 max-w-xl text-sm text-muted">
        Inventory source, refresh interval and data updates join this page in M2–M3.
      </p>
    </section>
  );
}
