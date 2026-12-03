import { useEffect, useState } from "react";
import type { InventoryStatus } from "../../shared/api";
import { THEME_LABELS, THEME_NAMES, type ThemeName } from "../config/themes";
import { applyTheme, getStoredTheme, saveTheme } from "../lib/theme";

const THEME_UI: { name: ThemeName; label: string }[] = THEME_NAMES.map((name) => ({
  name,
  label: THEME_LABELS[name],
}));

export default function SettingsView(): React.ReactElement {
  const [theme, setTheme] = useState<ThemeName>(() => getStoredTheme());
  const [inventory, setInventory] = useState<InventoryStatus | undefined>(undefined);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (window.api) void window.api.getInventoryStatus().then(setInventory);
  }, []);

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

      <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">Inventory</h2>
        <p className="mt-2 text-sm text-muted" data-testid="inventory-status">
          {inventoryStatusLine(inventory)}
        </p>
        <button
          type="button"
          data-testid="inventory-import"
          disabled={importing || !window.api}
          onClick={async () => {
            if (!window.api) return;
            setImporting(true);
            const result = await window.api.importInventory();
            setInventory(result);
            setImporting(false);
          }}
          className="mt-2 rounded-lg border border-accent px-3 py-2 text-sm text-accent hover:bg-bg-raised disabled:opacity-50"
        >
          Import inventory file…
        </button>
        <p className="mt-2 text-xs text-muted">
          Accepts a saved inventory.json (senpai format) or an AlecaFrame lastData.dat file.
        </p>
      </div>

      <p className="mt-4 max-w-xl text-sm text-muted">
        Refresh interval and data updates join this page in M3.
      </p>
    </section>
  );
}

function inventoryStatusLine(inv: InventoryStatus | undefined): string {
  if (!inv || inv.kind === "none") return "No inventory loaded.";
  if (inv.kind === "canceled") return "Import canceled.";
  if (inv.kind === "error") return `Import failed: ${inv.message}`;
  return `${inv.items} items, imported ${new Date(inv.at).toLocaleString()}`;
}
