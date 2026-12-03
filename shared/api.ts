// Shape of the typed `window.api` bridge exposed by the preload script.

export interface AppInfo {
  name: string;
  version: string;
}

/** Inventory acquisition status shown in the status bar / settings (SPEC M3). */
export type InventoryStatus =
  | { kind: "none" }
  | { kind: "canceled" }
  | { kind: "needs-consent" }
  | { kind: "imported"; items: number; path: string; at: string }
  | { kind: "error"; message: string };

/** "off" or minutes; hard floor 5 (SPEC §4, refreshPolicy enforces). */
export type RefreshMinutes = "off" | 5 | 10 | 30 | 60;

export interface AppSettings {
  scanConsent: boolean;
  refreshMinutes: RefreshMinutes;
}

export const DEFAULT_SETTINGS: AppSettings = {
  scanConsent: false,
  refreshMinutes: 10,
};

export interface WfcApi {
  ping(): Promise<AppInfo>;
  windowMinimize(): void;
  windowMaximize(): void;
  windowClose(): void;
  getInventoryStatus(): Promise<InventoryStatus>;
  importInventory(): Promise<InventoryStatus>;
  /** Scan game memory (consent-gated) and fetch inventory.php. */
  refreshInventory(): Promise<InventoryStatus>;
  getSettings(): Promise<AppSettings>;
  setSettings(next: Partial<AppSettings>): Promise<AppSettings>;
  /** Subscribe to main-process status pushes; returns unsubscribe. */
  onInventoryStatus(cb: (status: InventoryStatus) => void): () => void;
}
