import { useEffect, useState } from "react";
import type { AppSettings, DatabaseStatus, InventoryStatus } from "../shared/api";
import type { ViewName } from "../shared/views";
import TitleBar from "./app/TitleBar";
import Sidebar from "./app/Sidebar";
import StatusBar, { type BridgeStatus } from "./app/StatusBar";
import AboutDialog from "./app/AboutDialog";
import WelcomeDialog from "./app/WelcomeDialog";
import { loadSidebarState, saveSidebarState, type SidebarState } from "./app/sidebarState";
import DashboardView from "./views/DashboardView";
import WarframesView from "./views/WarframesView";
import WeaponsView from "./views/WeaponsView";
import PartsView from "./views/PartsView";
import RelicsView from "./views/RelicsView";
import ExcludedView from "./views/ExcludedView";
import SettingsView from "./views/SettingsView";
import { initTheme } from "./lib/theme";

const VIEWS: Record<ViewName, React.ComponentType> = {
  dashboard: DashboardView,
  warframes: WarframesView,
  weapons: WeaponsView,
  parts: PartsView,
  relics: RelicsView,
  excluded: ExcludedView,
  settings: SettingsView,
};

export default function App(): React.ReactElement {
  const [view, setView] = useState<ViewName>("dashboard");
  const [weaponCategory, setWeaponCategory] = useState<string | null>(null);
  const [sidebar, setSidebar] = useState<SidebarState>(() => loadSidebarState());
  const [bridge, setBridge] = useState<BridgeStatus>("loading");
  const [version, setVersion] = useState<string | undefined>(undefined);
  const [inventory, setInventory] = useState<InventoryStatus | undefined>(undefined);
  const [db, setDb] = useState<DatabaseStatus | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  useEffect(() => {
    initTheme(); // paint the persisted theme before first paint of content
  }, []);

  useEffect(() => {
    if (!window.api) {
      setBridge("no-bridge");
      return;
    }
    void window.api.ping().then((info) => {
      setVersion(info.version);
      setBridge("ok");
    });
    void window.api.getInventoryStatus().then(setInventory);
    void window.api.getDatabaseStatus().then(setDb); // status bar "data:" segment
    void window.api.getSettings().then(setSettings); // first-run welcome gate
    return window.api.onInventoryStatus(setInventory);
  }, []);

  // First-run gate: until `welcomeAsked` is recorded, the welcome popup (scan
  // consent + color-blind palette) covers the app. Every exit path patches
  // settings, and the returned settings close the gate.
  const finishWelcome = (patch: Partial<AppSettings>): void => {
    if (!window.api) return;
    void window.api.setSettings(patch).then(setSettings);
  };

  const onSidebarChange = (next: SidebarState): void => {
    setSidebar(next);
    saveSidebarState(next); // persisted immediately: survives restart (SPEC §3)
  };

  // Sidebar nav: only the Weapons view carries a category filter — clicking
  // a category drills in, clicking Weapons itself (or any other view) resets.
  const onNavSelect = (next: ViewName, category?: string | null): void => {
    setView(next);
    setWeaponCategory(next === "weapons" ? (category ?? null) : null);
  };

  const ActiveView = VIEWS[view];

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar
          current={view}
          weaponCategory={weaponCategory}
          onSelect={onNavSelect}
          state={sidebar}
          onStateChange={onSidebarChange}
          onAbout={() => setAboutOpen(true)}
        />
        <main className="min-w-0 flex-1 overflow-y-auto bg-bg-base p-6">
          {view === "weapons" ? (
            <WeaponsView weaponCategory={weaponCategory} />
          ) : view === "dashboard" ? (
            // P3: category cards on the dashboard drill into the matching
            // view (warframes, or weapons pre-filtered to the category).
            <DashboardView onDrill={onNavSelect} />
          ) : (
            <ActiveView />
          )}
        </main>
      </div>
      <StatusBar bridge={bridge} version={version} inventory={inventory} db={db} />
      {settings !== null && !settings.welcomeAsked && (
        <WelcomeDialog settings={settings} onDone={finishWelcome} />
      )}
      {aboutOpen && <AboutDialog version={version} onClose={() => setAboutOpen(false)} />}
    </div>
  );
}
