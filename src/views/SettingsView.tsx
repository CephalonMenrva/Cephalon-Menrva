import { useEffect, useState } from "react";
import type {
  AppSettings,
  DatabaseStatus,
  ExportResult,
  IconPrefetchProgress,
  InventoryStatus,
  RefreshMinutes,
  UpdateStatus,
} from "../../shared/api";
import { THEME_LABELS, THEME_NAMES, type ThemeName } from "../config/themes";
import { applyTheme, getStoredTheme, saveTheme } from "../lib/theme";

// Legal texts are surfaced verbatim in the About card (P1, featuresToAdd):
// single source of truth = the files themselves, inlined by Vite `?raw`.
import MIT_LICENSE from "../../LICENSE?raw";
import OFL_BARLOW from "../assets/fonts/OFL-barlow.txt?raw";
import OFL_RAJDHANI from "../assets/fonts/OFL-rajdhani.txt?raw";

const WFHELPER_URL = "https://github.com/WFHelper/wfhelper";

const THEME_UI: { name: ThemeName; label: string }[] = THEME_NAMES.map((name) => ({
  name,
  label: THEME_LABELS[name],
}));

const REFRESH_UI: { value: RefreshMinutes; label: string }[] = [
  { value: "off", label: "Off" },
  { value: 5, label: "5 min" },
  { value: 10, label: "10 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "60 min" },
];

export default function SettingsView(): React.ReactElement {
  const [theme, setTheme] = useState<ThemeName>(() => getStoredTheme());
  const [inventory, setInventory] = useState<InventoryStatus | undefined>(undefined);
  const [settings, setSettings] = useState<AppSettings | undefined>(undefined);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const [db, setDb] = useState<DatabaseStatus | null>(null);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [iconProgress, setIconProgress] = useState<IconPrefetchProgress | null>(null);
  const [iconsBusy, setIconsBusy] = useState(false);
  const [update, setUpdate] = useState<UpdateStatus | null>(null);

  useEffect(() => {
    if (!window.api) return;
    void window.api.getInventoryStatus().then(setInventory);
    void window.api.getSettings().then(setSettings);
    void window.api.getDatabaseStatus().then(setDb);
    void window.api.ping().then((info) => setAppVersion(info.version));
    void window.api.getUpdateStatus().then(setUpdate);
    const offInventory = window.api.onInventoryStatus(setInventory);
    const offIcons = window.api.onIconPrefetchProgress(setIconProgress);
    const offUpdate = window.api.onUpdateStatus(setUpdate);
    return () => {
      offInventory();
      offIcons();
      offUpdate();
    };
  }, []);

  const pickTheme = (next: ThemeName): void => {
    setTheme(next);
    saveTheme(next);
    applyTheme(next);
  };

  const patchSettings = async (patch: Partial<AppSettings>): Promise<void> => {
    if (!window.api) return;
    setSettings(await window.api.setSettings(patch));
  };

  const doRefresh = async (): Promise<void> => {
    if (!window.api) return;
    setRefreshing(true);
    const result = await window.api.refreshInventory();
    if (result.kind === "needs-consent") {
      // ToS gate (SPEC §4): ask before touching the game process.
      setShowConsent(true);
    } else {
      setInventory(result);
    }
    setRefreshing(false);
  };

  const acceptConsent = async (): Promise<void> => {
    setShowConsent(false);
    if (!window.api) return;
    await patchSettings({ scanConsent: true });
    setRefreshing(true);
    setInventory(await window.api.refreshInventory());
    setRefreshing(false);
  };

  const doDownloadIcons = async (): Promise<void> => {
    if (!window.api) return;
    setIconsBusy(true);
    try {
      await window.api.prefetchIcons();
    } finally {
      setIconsBusy(false);
    }
  };

  const doClearIcons = async (): Promise<void> => {
    if (!window.api) return;
    setIconsBusy(true);
    try {
      await window.api.clearIconCache();
      setIconProgress(null);
    } finally {
      setIconsBusy(false);
    }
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
        <div className="mt-2 flex flex-wrap gap-2">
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
            className="rounded-lg border border-accent px-3 py-2 text-sm text-accent hover:bg-bg-raised disabled:opacity-50"
          >
            Import inventory file…
          </button>
          <button
            type="button"
            data-testid="inventory-export"
            disabled={exporting || !window.api}
            onClick={async () => {
              if (!window.api) return;
              setExporting(true);
              setExportResult(await window.api.exportInventory());
              setExporting(false);
            }}
            className="rounded-lg border border-bg-raised px-3 py-2 text-sm text-primary hover:bg-bg-raised disabled:opacity-50"
          >
            Export snapshot…
          </button>
          <button
            type="button"
            data-testid="inventory-refresh"
            disabled={refreshing || !window.api}
            onClick={() => void doRefresh()}
            className="rounded-lg border border-accent px-3 py-2 text-sm text-accent hover:bg-bg-raised disabled:opacity-50"
          >
            Refresh from game
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">
          Accepts a saved inventory.json (senpai format), an AlecaFrame lastData.dat file, or a
          snapshot exported from this app. “Refresh from game” reads the auth string from a running
          Warframe process.
        </p>
        {exportResult && (
          <p className="mt-2 text-xs text-muted" data-testid="export-result">
            {exportResultLine(exportResult)}
          </p>
        )}

        {showConsent && (
          <div
            className="mt-3 rounded-lg border border-accent bg-bg-base p-3"
            data-testid="consent-gate"
          >
            <p className="text-sm text-primary">
              Reading game memory may conflict with DE&apos;s End User License Agreement. Cephalon
              Menrva only reads the session auth string already present in memory, never writes to
              the game. Use at your own risk.
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                data-testid="consent-accept"
                onClick={() => void acceptConsent()}
                className="rounded-lg border border-accent bg-accent px-3 py-2 text-sm text-bg-base"
              >
                I understand, allow memory scan
              </button>
              <button
                type="button"
                data-testid="consent-decline"
                onClick={() => setShowConsent(false)}
                className="rounded-lg border border-bg-raised px-3 py-2 text-sm text-muted hover:text-primary"
              >
                Not now
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">Auto-refresh</h2>
        <div
          className="mt-2 flex flex-wrap gap-2"
          role="radiogroup"
          aria-label="Auto-refresh interval"
          data-testid="refresh-interval"
        >
          {REFRESH_UI.map((opt) => (
            <button
              key={String(opt.value)}
              role="radio"
              aria-checked={settings?.refreshMinutes === opt.value}
              data-testid={`refresh-${opt.value}`}
              disabled={!window.api}
              onClick={() => void patchSettings({ refreshMinutes: opt.value })}
              className={`rounded-lg border px-3 py-2 text-sm ${
                settings?.refreshMinutes === opt.value
                  ? "border-accent text-accent"
                  : "border-bg-raised text-muted hover:text-primary"
              } disabled:opacity-50`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          Requires consent and a running game. Minimum interval is 5 minutes.
        </p>
        {settings && (
          <p className="mt-2 text-xs text-muted" data-testid="consent-state">
            Memory scan consent: {settings.scanConsent ? "granted" : "not granted"}
            {settings.scanConsent && (
              <button
                type="button"
                data-testid="consent-revoke"
                onClick={() => void patchSettings({ scanConsent: false })}
                className="ml-2 underline hover:text-primary"
              >
                Revoke
              </button>
            )}
          </p>
        )}
      </div>
      <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">Relic helper overlay</h2>
        <p className="mt-2 text-sm text-muted">
          Shows a small always-on-top list of what the in-game relic picker can still yield for your
          account. Uses the same EE.log game detection as auto-refresh.
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={settings?.relicOverlay ?? false}
          data-testid="overlay-toggle"
          disabled={!window.api || !settings}
          onClick={() => void patchSettings({ relicOverlay: !(settings?.relicOverlay ?? false) })}
          className={`mt-2 rounded-lg border px-3 py-2 text-sm ${
            settings?.relicOverlay
              ? "border-accent text-accent"
              : "border-bg-raised text-muted hover:text-primary"
          } disabled:opacity-50`}
        >
          {settings?.relicOverlay ? "On" : "Off"}
        </button>
      </div>
      <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">Item status rings</h2>
        <p className="mt-2 text-sm text-muted">
          Draws a colored ring around every Warframe/Weapon card:{" "}
          <span className="text-success">green = mastered</span>,{" "}
          <span className="text-warning">yellow = blueprint or parts owned but not finished</span>,{" "}
          <span className="text-danger">red = blueprint still missing</span>.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={settings?.gridRings ?? false}
            data-testid="rings-toggle"
            disabled={!window.api || !settings}
            onClick={() => void patchSettings({ gridRings: !(settings?.gridRings ?? false) })}
            className={`rounded-lg border px-3 py-2 text-sm ${
              settings?.gridRings
                ? "border-accent text-accent"
                : "border-bg-raised text-muted hover:text-primary"
            } disabled:opacity-50`}
          >
            {settings?.gridRings ? "On" : "Off"}
          </button>
        </div>
        <p className="mt-4 text-sm text-muted">
          Color-blind palette: <span className="text-info">blue = mastered</span>,{" "}
          <span className="text-orange">orange = blueprint still missing</span> (yellow stays).
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={settings?.colorBlindRings ?? false}
            data-testid="colorblind-toggle"
            disabled={!window.api || !settings || !(settings?.gridRings ?? true)}
            onClick={() =>
              void patchSettings({ colorBlindRings: !(settings?.colorBlindRings ?? false) })
            }
            className={`rounded-lg border px-3 py-2 text-sm ${
              settings?.colorBlindRings
                ? "border-accent text-accent"
                : "border-bg-raised text-muted hover:text-primary"
            } disabled:opacity-50`}
          >
            {settings?.colorBlindRings ? "On" : "Off"}
          </button>
        </div>
      </div>
      <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">Item icons</h2>
        <p className="mt-2 text-sm text-muted">
          Item tiles show Warframe art from browse.wf (DE game assets). Icons download on demand and
          are cached on this PC; “Download all” fetches the full set once so browsing works offline
          afterwards.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="icons-download"
            disabled={iconsBusy || !window.api}
            onClick={() => void doDownloadIcons()}
            className="rounded-lg border border-accent px-3 py-2 text-sm text-accent hover:bg-bg-raised disabled:opacity-50"
          >
            {iconProgress !== null && !iconProgress.done ? "Downloading…" : "Download all icons"}
          </button>
          <button
            type="button"
            data-testid="icons-clear"
            disabled={iconsBusy || !window.api}
            onClick={() => void doClearIcons()}
            className="rounded-lg border border-bg-raised px-3 py-2 text-sm text-primary hover:bg-bg-raised disabled:opacity-50"
          >
            Clear cache
          </button>
        </div>
        {iconProgress && (
          <p className="mt-2 text-xs text-muted" data-testid="icon-progress">
            {iconProgressDoneLine(iconProgress)}
          </p>
        )}
      </div>
      <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">Updates</h2>
        <p className="mt-2 text-sm text-muted" data-testid="update-status">
          {updateStatusLine(update)}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="update-check"
            disabled={update?.kind === "checking" || !window.api}
            onClick={() => void window.api?.checkForUpdates().then(setUpdate)}
            className="rounded-lg border border-accent px-3 py-2 text-sm text-accent hover:bg-bg-raised disabled:opacity-50"
          >
            Check for updates
          </button>
          {update?.kind === "available" && (
            <button
              type="button"
              data-testid="update-download"
              onClick={() => void window.api?.downloadUpdate().then(setUpdate)}
              className="rounded-lg border border-accent bg-accent px-3 py-2 text-sm text-bg-base"
            >
              Download update
            </button>
          )}
          {update?.kind === "downloaded" && (
            <button
              type="button"
              data-testid="update-install"
              onClick={() => window.api?.installUpdate()}
              className="rounded-lg border border-accent bg-accent px-3 py-2 text-sm text-bg-base"
            >
              Restart to update
            </button>
          )}
        </div>
      </div>
      <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">Bundled data</h2>
        <p className="mt-2 text-xs text-muted" data-testid="data-status">
          {dataStatusLine(db, appVersion)}
        </p>
      </div>

      {/* About (P1, featuresToAdd): version, license, attributions. The
          license texts are the actual repo/font files inlined via ?raw. */}
      <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
        <h2 className="font-display text-sm tracking-wide text-accent">About</h2>
        <p className="mt-2 text-sm text-muted" data-testid="about-line">
          Cephalon Menrva{appVersion === null ? "" : ` v${appVersion}`} — an unofficial, fan-made
          completion tracker for Warframe, with UI and inspiration from{" "}
          <button
            type="button"
            data-testid="about-wfhelper-link"
            className="underline hover:text-primary"
            onClick={() => void window.api?.openExternal(WFHELPER_URL)}
          >
            WFHelper
          </button>
          .
        </p>
        <p className="mt-2 text-xs text-muted" data-testid="about-disclaimer">
          Warframe and all related content are trademarks of Digital Extremes Ltd. Cephalon Menrva
          is not affiliated with, endorsed by, or sponsored by Digital Extremes.
        </p>
        <details className="mt-3 text-xs text-muted">
          <summary data-testid="about-license-toggle" className="cursor-pointer hover:text-primary">
            Code license: MIT
          </summary>
          <pre
            data-testid="about-license-text"
            className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded bg-bg-base p-2"
          >
            {MIT_LICENSE}
          </pre>
        </details>
        <details className="mt-2 text-xs text-muted">
          <summary data-testid="about-fonts-toggle" className="cursor-pointer hover:text-primary">
            Fonts: Barlow &amp; Rajdhani (SIL Open Font License 1.1)
          </summary>
          <pre
            data-testid="about-fonts-text"
            className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded bg-bg-base p-2"
          >
            {`— Barlow —\n${OFL_BARLOW}\n\n— Rajdhani —\n${OFL_RAJDHANI}`}
          </pre>
        </details>
      </div>
    </section>
  );
}

function inventoryStatusLine(inv: InventoryStatus | undefined): string {
  if (!inv || inv.kind === "none") return "No inventory loaded.";
  if (inv.kind === "canceled") return "Import canceled.";
  if (inv.kind === "needs-consent") return "Memory scan needs your consent first (see below).";
  if (inv.kind === "error") return `Last update failed: ${inv.message}`;
  return `${inv.items} items, updated ${new Date(inv.at).toLocaleString()}`;
}

function exportResultLine(r: ExportResult): string {
  if (r.kind === "canceled") return "Export canceled.";
  if (r.kind === "error") return `Export failed: ${r.message}`;
  return `Exported ${r.items} items to ${r.path}`;
}

function iconProgressDoneLine(p: IconPrefetchProgress): string {
  if (!p.done) return `Downloading icons… ${p.processed}/${p.total}`;
  const failed = p.failed > 0 ? `, ${p.failed} failed` : "";
  return `Icon download finished: ${p.processed}/${p.total}${failed}.`;
}

function updateStatusLine(s: UpdateStatus | null): string {
  if (!s || s.kind === "idle")
    return "Installed builds check for updates automatically at startup.";
  switch (s.kind) {
    case "checking":
      return "Checking for updates…";
    case "not-available":
      return `You are on the latest version (${s.current}).`;
    case "available":
      return `Update available: ${s.version}${s.releaseNotes ? ` — ${s.releaseNotes}` : ""}`;
    case "downloading":
      return `Downloading ${s.version}… ${s.percent}%`;
    case "downloaded":
      return `${s.version} downloaded — restart to apply.`;
    case "error":
      return `Update check failed: ${s.message}`;
  }
}

function dataStatusLine(db: DatabaseStatus | null, appVersion: string | null): string {
  const ver = appVersion === null ? "" : `App v${appVersion}. `;
  if (db === null) return `${ver}Data status unavailable.`;
  if (db.error !== null) return `${ver}Data load failed: ${db.error}`;
  if (!db.itemDb.ready) return `${ver}Item database missing — drop lookups disabled.`;
  return (
    `${ver}Item database: ${db.itemDb.entries} items, built ${new Date(db.itemDb.builtAt ?? 0).toLocaleDateString()}. ` +
    `Drop rows: ${db.drops.rows}. Relic tables: ${db.relics.tables}.`
  );
}
