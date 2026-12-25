// Single source of truth for IPC channel names (SPEC §2).
// Grouped by domain; preload + main + renderer all import from here.

export const IPC = {
  // App/system
  APP_PING: "app:ping",
  APP_GET_VERSION: "app:get-version",
  WINDOW_MINIMIZE: "window:minimize",
  WINDOW_MAXIMIZE: "window:maximize",
  WINDOW_CLOSE: "window:close",
  OPEN_EXTERNAL: "app:open-external",
  /** Reveal <userData>/logs/main.log in the file manager (troubleshooting). */
  LOG_SHOW: "app:show-log",
  /** Save a copy of <userData>/logs/main.log via a save dialog (bug reports). */
  LOG_EXPORT: "app:export-log",

  // Inventory (implemented in M3)
  INVENTORY_GET: "inventory:get",
  INVENTORY_GET_STATUS: "inventory:get-status",
  INVENTORY_UPDATED: "inventory:updated",
  INVENTORY_STATUS_UPDATED: "inventory:status-updated",
  INVENTORY_SET_SOURCE: "inventory:set-source",
  INVENTORY_IMPORT_FILE: "inventory:import-file",
  INVENTORY_REFRESH: "inventory:refresh",
  INVENTORY_EXPORT: "inventory:export",
  INVENTORY_CLEAR: "inventory:clear",

  // Databases (implemented in M2)
  DB_GET_ITEM_DATABASE: "db:get-item-database",
  DB_GET_DROP_SOURCES: "db:get-drop-sources",
  DB_STATUS: "db:status",

  // Completion engine (implemented in M4)
  COMPLETION_GET_SUMMARY: "completion:get-summary",
  COMPLETION_GET_CHECKLIST: "completion:get-checklist",
  /** Excluded-view rows: user-excluded items, newest first. */
  COMPLETION_GET_EXCLUDED: "completion:get-excluded",
  COMPLETION_SET_PIN: "completion:set-pin",
  COMPLETION_SET_EXCLUDE: "completion:set-exclude",

  // Crafting-ingredient usage (implemented in M6.8)
  CRAFTING_GET_USAGE: "crafting:get-usage",

  // Relic tracking (implemented in M6)
  RELICS_GET_VIEW: "relics:get-view",

  // Relic-picker overlay window (implemented in M6.3)
  OVERLAY_EVENT: "overlay:event",
  /** 2026-12-21: overlay ✕ — hide now (EE.log has no signal for Esc->hub). */
  OVERLAY_HIDE: "overlay:hide",
  /** 2026-12-25: validate + register the user-chosen toggle hotkey. */
  OVERLAY_HOTKEY_SET: "overlay:hotkey-set",

  // Item icons (implemented in M6.5)
  ICONS_PREFETCH: "icons:prefetch",
  ICONS_CLEAR_CACHE: "icons:clear-cache",
  ICONS_PREFETCH_PROGRESS: "icons:prefetch-progress",

  // Auto-update (implemented in M6.4)
  UPDATE_CHECK: "update:check",
  UPDATE_DOWNLOAD: "update:download",
  UPDATE_INSTALL: "update:install",
  UPDATE_GET_STATUS: "update:get-status",
  UPDATE_STATUS: "update:status",

  // Settings
  SETTINGS_GET: "settings:get",
  SETTINGS_SET: "settings:set",
} as const;

export type IpcChannel = (typeof IPC)[keyof typeof IPC];

// Allow-list of channels the renderer may invoke (preload guards).
export const RENDERER_CHANNELS = Object.values(IPC) as IpcChannel[];
