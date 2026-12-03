// Shape of the typed `window.api` bridge exposed by the preload script.

export interface AppInfo {
  name: string;
  version: string;
}

/** Inventory acquisition status shown in the status bar / settings (SPEC M3). */
export type InventoryStatus =
  | { kind: "none" }
  | { kind: "canceled" }
  | { kind: "imported"; items: number; path: string; at: string }
  | { kind: "error"; message: string };

export interface WfcApi {
  ping(): Promise<AppInfo>;
  windowMinimize(): void;
  windowMaximize(): void;
  windowClose(): void;
  getInventoryStatus(): Promise<InventoryStatus>;
  importInventory(): Promise<InventoryStatus>;
  /** Subscribe to main-process status pushes; returns unsubscribe. */
  onInventoryStatus(cb: (status: InventoryStatus) => void): () => void;
}
