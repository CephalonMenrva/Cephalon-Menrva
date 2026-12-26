import { useEffect, useRef, useState } from "react";
import type {
  AppSettings,
  DatabaseStatus,
  ExportResult,
  IconPrefetchProgress,
  InventoryStatus,
  LogExportResult,
  RefreshMinutes,
  RelicOverlayFilter,
  UpdateStatus,
} from "../../shared/api";
import { whenLabel } from "../app/whenLabel";
import HotkeyPicker from "../app/HotkeyPicker";
import InfoHint from "../app/InfoHint";
import RingLegend from "../app/RingLegend";
import ToggleSwitch from "../app/ToggleSwitch";
import {
  DEFAULT_OVERLAY_HOTKEY,
  describeHotkey,
  type OverlayHotkeyResult,
} from "../../shared/hotkey";
import { THEME_LABELS, THEME_NAMES, type ThemeName } from "../config/themes";
import { applyTheme, getStoredTheme, saveTheme } from "../lib/theme";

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

const OVERLAY_FILTER_UI: { value: RelicOverlayFilter; label: string }[] = [
  { value: "all", label: "All useful relics" },
  { value: "pinned", label: "Pinned items only" },
  { value: "pinned-first", label: "Pinned items first" },
];

// 2026-12-26 (redesign): the nine-card scroll split into five tabs under the
// heading. General is the default and carries Updates + Bundled data, so the
// packaged e2e's "cog -> update-status / data-status" checks keep working
// without a click. The ToS consent gate lives entirely inside the Inventory
// tab (both cards that can open it are there) — no cross-tab consent state.
const SETTINGS_TABS = ["general", "inventory", "overlay", "items", "support"] as const;
type SettingsTab = (typeof SETTINGS_TABS)[number];
const TAB_LABELS: Record<SettingsTab, string> = {
  general: "General",
  inventory: "Inventory",
  overlay: "Overlay",
  items: "Items",
  support: "Support",
};

export default function SettingsView(): React.ReactElement {
  const [theme, setTheme] = useState<ThemeName>(() => getStoredTheme());
  const [inventory, setInventory] = useState<InventoryStatus | undefined>(undefined);
  const [settings, setSettings] = useState<AppSettings | undefined>(undefined);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportingLog, setExportingLog] = useState(false);
  const [logExportResult, setLogExportResult] = useState<LogExportResult | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [clearing, setClearing] = useState(false);
  // Which card opened the ToS consent gate: the Inventory section ("Refresh
  // from game") or the Auto-refresh section (interval pick / grant button).
  const [showConsent, setShowConsent] = useState<"inventory" | "auto" | null>(null);
  const [db, setDb] = useState<DatabaseStatus | null>(null);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [iconProgress, setIconProgress] = useState<IconPrefetchProgress | null>(null);
  const [iconsBusy, setIconsBusy] = useState(false);
  const [update, setUpdate] = useState<UpdateStatus | null>(null);
  const [tab, setTab] = useState<SettingsTab>("general");
  const tabRefs = useRef<Partial<Record<SettingsTab, HTMLButtonElement | null>>>({});

  // Roving focus for the tablist: arrows move (and wrap), Home/End jump.
  const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, current: SettingsTab): void => {
    const idx = SETTINGS_TABS.indexOf(current);
    let next: SettingsTab | null = null;
    if (e.key === "ArrowRight") next = SETTINGS_TABS[(idx + 1) % SETTINGS_TABS.length];
    else if (e.key === "ArrowLeft")
      next = SETTINGS_TABS[(idx + SETTINGS_TABS.length - 1) % SETTINGS_TABS.length];
    else if (e.key === "Home") next = SETTINGS_TABS[0];
    else if (e.key === "End") next = SETTINGS_TABS[SETTINGS_TABS.length - 1];
    if (next === null) return;
    e.preventDefault();
    setTab(next);
    tabRefs.current[next]?.focus();
  };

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

  // Overlay toggle hotkey (2026-12-25): main validates + registers before
  // persisting, so the picker only sees ok once the combo is actually live;
  // the re-fetch syncs the stored value into the view.
  const setOverlayHotkey = async (combo: string): Promise<OverlayHotkeyResult> => {
    if (!window.api) return { ok: false, reason: "invalid" };
    const result = await window.api.setOverlayHotkey(combo);
    if (result.ok) setSettings(await window.api.getSettings());
    return result;
  };

  const doRefresh = async (from: "inventory" | "auto"): Promise<void> => {
    if (!window.api) return;
    setRefreshing(true);
    const result = await window.api.refreshInventory();
    if (result.kind === "needs-consent") {
      // ToS gate (SPEC §4): ask before touching the game process.
      setShowConsent(from);
    } else {
      setInventory(result);
    }
    setRefreshing(false);
  };

  // Manual-testing aid: wipe the stored snapshot back to a blank slate.
  // Settings/consent survive; the status push refetches every view.
  const doClearInventory = async (): Promise<void> => {
    if (!window.api) return;
    setClearing(true);
    try {
      setInventory(await window.api.clearInventory());
    } finally {
      setClearing(false);
    }
  };

  const acceptConsent = async (): Promise<void> => {
    setShowConsent(null);
    if (!window.api) return;
    await patchSettings({ scanConsent: true });
    setRefreshing(true);
    setInventory(await window.api.refreshInventory());
    setRefreshing(false);
  };

  // Picking an interval is the moment of intent: without consent the timer
  // never arms (bug report 2026-12-05 — the choice silently did nothing),
  // so open the ToS gate right here instead of parking a paused schedule.
  const pickInterval = async (value: RefreshMinutes): Promise<void> => {
    const needsConsent = value !== "off" && settings !== undefined && !settings.scanConsent;
    await patchSettings({ refreshMinutes: value });
    if (needsConsent) setShowConsent("auto");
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

  // Shared ToS gate (SPEC §4), rendered inside whichever card opened it:
  // "Refresh from game" (inventory) or the auto-refresh controls.
  const consentGate = (
    <div className="mt-3 rounded-lg border border-accent bg-bg-base p-3" data-testid="consent-gate">
      <p className="text-sm text-primary">
        Reading game memory may conflict with DE&apos;s End User License Agreement. Cephalon Menrva
        only reads the session auth string already present in memory, never writes to the game. Use
        at your own risk.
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
          onClick={() => setShowConsent(null)}
          className="rounded-lg border border-bg-raised px-3 py-2 text-sm text-muted hover:text-primary"
        >
          Not now
        </button>
      </div>
    </div>
  );

  return (
    <section>
      <h1 className="font-display text-2xl text-primary">Settings</h1>
      <div
        className="mt-4 flex flex-wrap gap-2"
        role="tablist"
        aria-label="Settings sections"
        data-testid="settings-tabs"
      >
        {SETTINGS_TABS.map((t) => (
          <button
            key={t}
            ref={(el) => {
              tabRefs.current[t] = el;
            }}
            id={`settings-tab-${t}`}
            type="button"
            role="tab"
            aria-selected={tab === t}
            aria-controls={`settings-panel-${t}`}
            data-testid={`settings-tab-${t}`}
            onClick={() => setTab(t)}
            onKeyDown={(e) => onTabKeyDown(e, t)}
            className={`rounded-lg border px-3 py-2 text-sm ${
              tab === t
                ? "border-accent text-accent"
                : "border-bg-raised text-muted hover:text-primary"
            }`}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>
      {tab === "general" && (
        <div role="tabpanel" id="settings-panel-general" aria-labelledby="settings-tab-general">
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
            {/* featuresToAdd.md #4: one line per bundled source instead of a
            single merged sentence; #7 adds the build dates the bundles
            record (drop-rows.json carries no stamp of its own). */}
            <div className="mt-2 text-xs text-muted" data-testid="data-status">
              {dataStatusLines(db, appVersion).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </div>
        </div>
      )}
      {tab === "inventory" && (
        <div role="tabpanel" id="settings-panel-inventory" aria-labelledby="settings-tab-inventory">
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
                onClick={() => void doRefresh("inventory")}
                className="rounded-lg border border-accent px-3 py-2 text-sm text-accent hover:bg-bg-raised disabled:opacity-50"
              >
                Refresh from game
              </button>
              <button
                type="button"
                data-testid="inventory-clear"
                disabled={clearing || !window.api || inventory?.kind === "none"}
                onClick={() => void doClearInventory()}
                className="rounded-lg border border-bg-raised px-3 py-2 text-sm text-primary hover:bg-bg-raised disabled:opacity-50"
              >
                {clearing ? "Clearing…" : "Clear cache"}
              </button>
            </div>
            <p className="mt-2 text-xs text-muted">
              Accepts a saved inventory.json (senpai format), an AlecaFrame lastData.dat file, or a
              snapshot exported from this app. “Refresh from game” reads the auth string from a
              running Warframe process. “Clear cache” deletes the stored snapshot so you can start
              from a blank slate (settings and consent are kept).
            </p>
            {exportResult && (
              <p className="mt-2 text-xs text-muted" data-testid="export-result">
                {exportResultLine(exportResult)}
              </p>
            )}

            {showConsent === "inventory" && consentGate}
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
                  onClick={() => void pickInterval(opt.value)}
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
            {settings && settings.refreshMinutes !== "off" && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {settings.scanConsent ? (
                  <button
                    type="button"
                    data-testid="sync-now"
                    disabled={refreshing || !window.api}
                    onClick={() => void doRefresh("auto")}
                    className="rounded-lg border border-accent px-3 py-2 text-sm text-accent hover:bg-bg-raised disabled:opacity-50"
                  >
                    {refreshing ? "Syncing…" : "Sync now"}
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="grant-consent"
                    onClick={() => setShowConsent("auto")}
                    className="rounded-lg border border-accent px-3 py-2 text-sm text-accent hover:bg-bg-raised"
                  >
                    Grant consent
                  </button>
                )}
              </div>
            )}
            <p className="mt-2 text-xs text-muted">
              Requires consent and a running game. Minimum interval is 5 minutes.
            </p>
            {settings && settings.refreshMinutes !== "off" && !settings.scanConsent && (
              <p className="mt-2 text-xs text-warning" data-testid="auto-refresh-paused">
                Auto-refresh is paused: without memory scan consent the schedule never runs. Grant
                consent to activate it.
              </p>
            )}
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
            {showConsent === "auto" && consentGate}
          </div>
        </div>
      )}
      {tab === "overlay" && (
        <div role="tabpanel" id="settings-panel-overlay" aria-labelledby="settings-tab-overlay">
          <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
            <h2 className="font-display text-sm tracking-wide text-accent">
              Overlay behavior{" "}
              {/* 2026-12-26 copy cleanup: the drag/EE.log details moved off the
                  paragraph and into this hover hint. */}
              <InfoHint
                testId="overlay-behavior-info"
                label="About the relic overlay"
                text="Drag the panel to move it — the position is remembered. Uses the same EE.log game detection as auto-refresh."
              />
            </h2>
            <p className="mt-2 text-sm text-muted">
              Shows a small fully transparent, always-on-top list of the relics <em>you own</em>{" "}
              that can still drop something you need, while the in-game relic picker is open. If
              detection lags, press{" "}
              <strong>{describeHotkey(settings?.overlayHotkey ?? DEFAULT_OVERLAY_HOTKEY)}</strong>{" "}
              to show or hide the panel instantly.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-sm text-primary">Relic overlay</span>
              <ToggleSwitch
                testId="overlay-toggle"
                label="Relic overlay"
                checked={settings?.relicOverlay ?? false}
                disabled={!window.api || !settings}
                onChange={(next) => void patchSettings({ relicOverlay: next })}
              />
            </div>
            <HotkeyPicker
              value={settings?.overlayHotkey ?? DEFAULT_OVERLAY_HOTKEY}
              disabled={!window.api || !settings}
              onSet={setOverlayHotkey}
            />
            <div className="mt-3 flex items-center gap-2">
              <span className="text-sm text-primary">Run in background</span>
              {/* 2026-12-26 copy cleanup: lifecycle explanation moved into the
                  ⓘ hover hint. */}
              <InfoHint
                testId="overlay-background-info"
                label="About run in background"
                text={
                  'When off (default), closing the app window closes the overlay and exits the app. When on, the overlay keeps watching for the relic picker even after the window is closed — end "Cephalon Menrva" in the task manager to stop it.'
                }
              />
              <ToggleSwitch
                testId="overlay-background-toggle"
                label="Run in background"
                checked={settings?.backgroundOverlay ?? false}
                disabled={!window.api || !settings}
                onChange={(next) => void patchSettings({ backgroundOverlay: next })}
              />
            </div>
          </div>
          {/* 2026-12-26: the one relic-helper card split into two groupings —
              behavior (above) vs. what the overlay lists (below). */}
          <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
            <h2 className="font-display text-sm tracking-wide text-accent">Overlay contents</h2>
            <p className="mt-2 text-sm text-muted">
              Which relics the overlay lists:{" "}
              {/* 2026-12-26 copy cleanup: the pinned-filters explanation moved
                  from a trailing paragraph into this hover hint. */}
              <InfoHint
                testId="overlay-contents-info"
                label="About the pinned filters"
                text={
                  '"Pinned" means items pinned as working-on in the dashboard; the overlay then lists only relics that can still drop their parts (or lists those first).'
                }
              />
            </p>
            <div
              className="mt-2 flex flex-wrap gap-2"
              role="radiogroup"
              aria-label="Overlay relic list"
              data-testid="overlay-filter"
            >
              {OVERLAY_FILTER_UI.map((opt) => (
                <button
                  key={opt.value}
                  role="radio"
                  aria-checked={settings?.relicOverlayFilter === opt.value}
                  data-testid={`overlay-filter-${opt.value}`}
                  disabled={!window.api || !settings}
                  onClick={() => void patchSettings({ relicOverlayFilter: opt.value })}
                  className={`rounded-lg border px-3 py-2 text-sm ${
                    settings?.relicOverlayFilter === opt.value
                      ? "border-accent text-accent"
                      : "border-bg-raised text-muted hover:text-primary"
                  } disabled:opacity-50`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {tab === "items" && (
        <div role="tabpanel" id="settings-panel-items" aria-labelledby="settings-tab-items">
          <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
            <h2 className="font-display text-sm tracking-wide text-accent">Item status rings</h2>
            <p className="mt-2 text-sm text-muted">
              Draws a colored ring around every Warframe/Weapon card. What the colors mean:
            </p>
            <div className="mt-2 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="w-24 shrink-0 text-xs text-muted">Normal</span>
                <RingLegend colorBlind={false} testId="ring-legend-normal" />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="w-24 shrink-0 text-xs text-muted">Color-blind</span>
                <RingLegend colorBlind testId="ring-legend-colorblind" />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="text-sm text-primary">Show rings</span>
              <ToggleSwitch
                testId="rings-toggle"
                label="Show status rings"
                checked={settings?.gridRings ?? false}
                disabled={!window.api || !settings}
                onChange={(next) => void patchSettings({ gridRings: next })}
              />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-sm text-primary">Color-blind palette</span>
              <ToggleSwitch
                testId="colorblind-toggle"
                label="Color-blind ring palette"
                checked={settings?.colorBlindRings ?? false}
                disabled={!window.api || !settings || !(settings?.gridRings ?? true)}
                onChange={(next) => void patchSettings({ colorBlindRings: next })}
              />
            </div>
          </div>
          <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
            <h2 className="font-display text-sm tracking-wide text-accent">Item icons</h2>
            <p className="mt-2 text-sm text-muted">
              Item tiles show Warframe art from browse.wf (DE game assets). Icons download on demand
              and are cached on this PC; “Download all” fetches the full set once so browsing works
              offline afterwards.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="icons-download"
                disabled={iconsBusy || !window.api}
                onClick={() => void doDownloadIcons()}
                className="rounded-lg border border-accent px-3 py-2 text-sm text-accent hover:bg-bg-raised disabled:opacity-50"
              >
                {iconProgress !== null && !iconProgress.done
                  ? "Downloading…"
                  : "Download all icons"}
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
        </div>
      )}
      {tab === "support" && (
        <div role="tabpanel" id="settings-panel-support" aria-labelledby="settings-tab-support">
          <div className="mt-4 max-w-xl rounded-lg border border-bg-raised bg-bg-surface p-4">
            <h2 className="font-display text-sm tracking-wide text-accent">Troubleshooting logs</h2>
            <p className="mt-2 text-sm text-muted">
              Cephalon Menrva records game detection, inventory refreshes and overlay events to a
              local log file. Open it to see what the app is doing right now, or export a copy to
              attach to a bug report.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="inventory-show-log"
                disabled={!window.api}
                onClick={() => void window.api?.showLog()}
                title="Reveal the log file in your file manager"
                className="rounded-lg border border-bg-raised px-3 py-2 text-sm text-primary hover:bg-bg-raised disabled:opacity-50"
              >
                Show troubleshooting log
              </button>
              <button
                type="button"
                data-testid="inventory-export-log"
                disabled={exportingLog || !window.api}
                onClick={async () => {
                  if (!window.api) return;
                  setExportingLog(true);
                  setLogExportResult(await window.api.exportLog());
                  setExportingLog(false);
                }}
                title="Save a copy of the log to a file you choose — attach it to bug reports"
                className="rounded-lg border border-bg-raised px-3 py-2 text-sm text-primary hover:bg-bg-raised disabled:opacity-50"
              >
                {exportingLog ? "Exporting…" : "Export log…"}
              </button>
            </div>
            {logExportResult && (
              <p className="mt-2 text-xs text-muted" data-testid="log-export-result">
                {logExportResultLine(logExportResult)}
              </p>
            )}
          </div>
        </div>
      )}
      {/* About moved out of Settings into its own dialog (ⓘ beside the
          settings cog) — see src/app/AboutDialog.tsx. */}
    </section>
  );
}

function inventoryStatusLine(inv: InventoryStatus | undefined): string {
  if (!inv || inv.kind === "none") return "No inventory loaded.";
  if (inv.kind === "canceled") return "Import canceled.";
  if (inv.kind === "needs-consent") return "Memory scan needs your consent first (see below).";
  if (inv.kind === "scanning")
    return "Scanning game memory for the auth string — the app stays responsive; this can take a moment.";
  if (inv.kind === "game-closed")
    return "Warframe isn't running — start the game and press Refresh now, or import a snapshot file below.";
  if (inv.kind === "error") return `Last update failed: ${inv.message}`;
  return `${inv.items} items, updated ${new Date(inv.at).toLocaleString()}`;
}

function logExportResultLine(r: LogExportResult): string {
  if (r.kind === "canceled") return "Log export canceled.";
  if (r.kind === "error") return `Log export failed: ${r.message}`;
  return `Log exported to ${r.path}`;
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

// featuresToAdd.md #4/#7: one line per bundled source, each naming the
// build date the bundle records. The app-version stamp leads when known.
function dataStatusLines(db: DatabaseStatus | null, appVersion: string | null): string[] {
  const ver = appVersion === null ? [] : [`App v${appVersion}.`];
  if (db === null) return [...ver, "Data status unavailable."];
  if (db.error !== null) return [...ver, `Data load failed: ${db.error}`];
  if (!db.itemDb.ready) return [...ver, "Item database missing — drop lookups disabled."];
  const built = (iso: string | null): string => {
    const when = whenLabel(iso);
    return when === null ? "build date unknown" : `built ${when}`;
  };
  return [
    ...ver,
    `Item database: ${db.itemDb.entries} items — ${built(db.itemDb.builtAt)}.`,
    `Drop rows: ${db.drops.rows}.`,
    `Relic tables: ${db.relics.tables} — ${built(db.relics.builtAt)}.`,
  ];
}
