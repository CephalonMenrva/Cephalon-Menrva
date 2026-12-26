// Shape of the typed `window.api` bridge exposed by the preload script.

import type {
  ChecklistEntry,
  ChecklistPart,
  CompletionOverrides,
  CompletionSummary,
  CraftHaveNeed,
  Stage,
} from "../main/completion/types";
import type { CraftingUsage, CraftingUsageEdge } from "../main/crafting/types";
import type { DropRow } from "../main/data/dropData";
import type { ItemDb } from "../main/data/itemDb/types";
import type { RelicReward, RelicState } from "../main/data/relicData";
import type {
  RelicEntry,
  RelicFilter,
  RelicOwnership,
  RelicRewardView,
  RelicTierStat,
  RelicView,
} from "../main/relics/engine";

export type { ChecklistEntry, ChecklistPart, CompletionOverrides, CompletionSummary, Stage };
export type { CraftHaveNeed };
export type { CraftingUsage, CraftingUsageEdge };
export type {
  DropRow,
  ItemDb,
  RelicEntry,
  RelicFilter,
  RelicOwnership,
  RelicRewardView,
  RelicTierStat,
  RelicView,
};
export type { RelicReward, RelicState };
import { DEFAULT_OVERLAY_HOTKEY, type OverlayHotkeyResult } from "./hotkey";

export type { OverlayHotkeyResult } from "./hotkey";

export interface AppInfo {
  name: string;
  version: string;
}

/** Inventory acquisition status shown in the status bar / settings (SPEC M3). */
export type InventoryStatus =
  | { kind: "none" }
  | { kind: "canceled" }
  | { kind: "needs-consent" }
  /** A memory scan is running. The walk is async now (the app stays
   *  responsive), but it still takes seconds on a loaded game — the bar says
   *  what is happening instead of looking frozen (2026-12-10 freeze report). */
  | { kind: "scanning" }
  /** A refresh ran but the game process was not there — benign, not an error
   *  (2026-12-10: the status bar used to show the generic "import failed"). */
  | { kind: "game-closed" }
  | { kind: "imported"; items: number; path: string; at: string }
  | { kind: "error"; message: string };

/** "off" or minutes; hard floor 5 (SPEC §4, refreshPolicy enforces). */
export type RefreshMinutes = "off" | 5 | 10 | 30 | 60;

/**
 * Which relics the picker overlay lists (2026-12-20 overlay fixes):
 * - "all": every owned relic that can still drop something needed;
 * - "pinned": only relics tied to pinned ("working on") checklist items;
 * - "pinned-first": pinned-related relics on top, the rest below.
 */
export type RelicOverlayFilter = "all" | "pinned" | "pinned-first";

/**
 * Manual era restriction for the overlay (2026-12-21): pre-mission relic
 * screens show an era lock (e.g. "NEO ERA") that EE.log never tags, so the
 * player sets it on the overlay when auto-detection comes up empty. The
 * in-mission mission tag always wins over it. "auto" = trust the log only.
 */
export type OverlayEra = "auto" | "Lith" | "Meso" | "Neo" | "Axi" | "Requiem" | "Omnia";

/** Result of the Settings "export snapshot" action (SPEC M5.1). */
export type ExportResult =
  | { kind: "canceled" }
  | { kind: "exported"; path: string; items: number }
  | { kind: "error"; message: string };

/** Result of the Settings "export log" action (troubleshooting, 2026-12-10):
 *  saves a copy of the main-process log to a user-chosen file. */
export type LogExportResult =
  { kind: "canceled" } | { kind: "exported"; path: string } | { kind: "error"; message: string };

export interface AppSettings {
  scanConsent: boolean;
  refreshMinutes: RefreshMinutes;
  /** M6.3: show the "what do I still need" overlay when the in-game relic picker opens. */
  relicOverlay: boolean;
  /** 2026-12-20: which relics the overlay lists (see RelicOverlayFilter). */
  relicOverlayFilter: RelicOverlayFilter;
  /** 2026-12-21: manual era lock for the overlay (see OverlayEra). */
  relicOverlayEra: OverlayEra;
  /**
   * 2026-12-25: overlay toggle accelerator (Electron format, see
   * shared/hotkey.ts). Default Ctrl+Alt+Space — the old Ctrl+Shift+Space
   * clashed with Warframe's own keybinds.
   */
  overlayHotkey: string;
  /**
   * 2026-12-26: keep the overlay alive after the app window is closed (the
   * hidden prewarmed overlay window would otherwise keep the process — and
   * the EE.log watcher + hotkey — running invisibly). Off by default:
   * closing the app window exits the app; on = overlay keeps working in
   * the background until the app is quit from the tray/task manager.
   */
  backgroundOverlay: boolean;
  /** M6.5d: first-run "download all icons?" prompt has been answered. */
  iconPrefetchAsked: boolean;
  /** First-run welcome popup (scan consent + color-blind palette) answered. */
  welcomeAsked: boolean;
  /** Colour-coded status rings on item cards (green/yellow/red by stage). */
  gridRings: boolean;
  /** Color-blind ring palette: blue replaces green, orange replaces red. */
  colorBlindRings: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  scanConsent: false,
  refreshMinutes: 10,
  relicOverlay: true,
  relicOverlayFilter: "all",
  relicOverlayEra: "auto",
  overlayHotkey: DEFAULT_OVERLAY_HOTKEY,
  backgroundOverlay: false,
  iconPrefetchAsked: false,
  welcomeAsked: false,
  gridRings: true,
  colorBlindRings: false,
};

/** M6.5d: progress push while "download all icons" runs. */
export interface IconPrefetchProgress {
  done: boolean;
  processed: number;
  total: number;
  failed: number;
}

/** Main -> overlay window push (SPEC M6.3). `tier` = active void mission era. */
export type OverlayEvent = { kind: "open"; tier: string | null } | { kind: "close" };

/** M6.4: auto-update lifecycle, merged into one status for the UI
 *  (SPEC §9 "auto-update"; unsigned builds — NSIS + AppImage only). */
export type UpdateStatus =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "not-available"; current: string }
  | { kind: "available"; version: string; releaseNotes: string | null }
  | { kind: "downloading"; version: string; percent: number }
  | { kind: "downloaded"; version: string }
  | { kind: "error"; message: string };

/** Bundled-data readiness for the status bar (SPEC §6 "data:" segment).
 *  featuresToAdd.md #4/#7 (2026-12-24): every source reports on its own
 *  line, and wherever the bundle records a build stamp (item DB, relic
 *  tables) it is surfaced so the UI can name the data's age. drop-rows.json
 *  carries no stamp of its own — only its row count. */
export interface DatabaseStatus {
  itemDb: { ready: boolean; builtAt: string | null; entries: number };
  drops: { ready: boolean; rows: number };
  relics: { ready: boolean; builtAt: string | null; tables: number };
  error: string | null;
}

export interface WfcApi {
  ping(): Promise<AppInfo>;
  windowMinimize(): void;
  windowMaximize(): void;
  windowClose(): void;
  /** Open an http(s) URL in the user's default browser (About links). */
  openExternal(url: string): Promise<void>;
  /** Reveal the main-process log file in the file manager (troubleshooting). */
  showLog(): Promise<void>;
  /** Save a copy of the main-process log to a user-chosen file (bug reports). */
  exportLog(): Promise<LogExportResult>;
  getInventoryStatus(): Promise<InventoryStatus>;
  importInventory(): Promise<InventoryStatus>;
  /** Save the current snapshot as JSON (re-importable). */
  exportInventory(): Promise<ExportResult>;
  /** Scan game memory (consent-gated) and fetch inventory.php. */
  refreshInventory(): Promise<InventoryStatus>;
  /** Wipe the stored snapshot (memory + disk) back to a blank slate. */
  clearInventory(): Promise<InventoryStatus>;
  getSettings(): Promise<AppSettings>;
  setSettings(next: Partial<AppSettings>): Promise<AppSettings>;
  /**
   * 2026-12-25: validate + register the overlay toggle hotkey (Settings ->
   * Relic helper overlay). Persisted only when registration succeeds; a
   * combo another app owns comes back as { ok: false, reason: "taken" }.
   */
  setOverlayHotkey(combo: string): Promise<OverlayHotkeyResult>;
  /** Subscribe to main-process status pushes; returns unsubscribe. */
  onInventoryStatus(cb: (status: InventoryStatus) => void): () => void;
  getItemDatabase(): Promise<ItemDb>;
  getDropSources(name: string, limit?: number): Promise<DropRow[]>;
  getDatabaseStatus(): Promise<DatabaseStatus>;
  getCompletionSummary(): Promise<CompletionSummary>;
  getCompletionChecklist(): Promise<ChecklistEntry[]>;
  /** Excluded-view rows (newest first); Restore = setCompletionExclude again. */
  getCompletionExcluded(): Promise<ChecklistEntry[]>;
  /** Toggle user pin/exclusion; returns the updated override lists. */
  setCompletionPin(uniqueName: string): Promise<CompletionOverrides>;
  setCompletionExclude(uniqueName: string): Promise<CompletionOverrides>;
  /** M6.8: weapons used as crafting ingredients (live wiki, bundled fallback). */
  getCraftingUsage(): Promise<CraftingUsage>;
  /** Relic grid data: tables + ownership + "still helps" rewards (SPEC M6). */
  getRelicView(): Promise<RelicView>;
  /** Overlay window lifecycle pushes (SPEC M6.3); returns unsubscribe. */
  onOverlayEvent(cb: (ev: OverlayEvent) => void): () => void;
  /** 2026-12-21: hide the overlay immediately (its ✕ button). */
  hideOverlay(): void;
  /** M6.5d: queue a background download of the full icon set (progress via event). */
  prefetchIcons(): Promise<void>;
  /** M6.5d: delete the local icon cache; tiles fall back to on-demand fetch. */
  clearIconCache(): Promise<void>;
  /** M6.5d: subscribe to icon prefetch progress; returns unsubscribe. */
  onIconPrefetchProgress(cb: (p: IconPrefetchProgress) => void): () => void;
  /** M6.4: ask the updater for a new release (packaged builds only). */
  checkForUpdates(): Promise<UpdateStatus>;
  /** M6.4: start downloading the pending release. */
  downloadUpdate(): Promise<UpdateStatus>;
  /** M6.4: quit + run the downloaded installer. */
  installUpdate(): void;
  getUpdateStatus(): Promise<UpdateStatus>;
  /** M6.4: subscribe to update status pushes; returns unsubscribe. */
  onUpdateStatus(cb: (s: UpdateStatus) => void): () => void;
}
