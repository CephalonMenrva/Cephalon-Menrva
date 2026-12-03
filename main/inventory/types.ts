// Normalized inventory model (SPEC §5). Pure data — no Electron imports.

export interface InventoryEntry {
  count: number;
  /** 0-30; 30 == fully leveled. */
  level: number;
  /** level >= 30. */
  mastered: boolean;
}

export interface NormalizedInventory {
  fetchedAt: string; // ISO
  accountId: string;
  /** uniqueName -> ownership. Map, but JSON-serializable via entriesArray. */
  entries: Map<string, InventoryEntry>;
  rawPath: string;
}

/** JSON-friendly mirror of NormalizedInventory for IPC/persistence. */
export interface SerializedInventory {
  fetchedAt: string;
  accountId: string;
  entries: Array<[string, InventoryEntry]>;
  rawPath: string;
}

export function serializeInventory(inv: NormalizedInventory): SerializedInventory {
  return {
    fetchedAt: inv.fetchedAt,
    accountId: inv.accountId,
    entries: [...inv.entries.entries()],
    rawPath: inv.rawPath,
  };
}

export function deserializeInventory(data: SerializedInventory): NormalizedInventory {
  return {
    fetchedAt: data.fetchedAt,
    accountId: data.accountId,
    entries: new Map(data.entries),
    rawPath: data.rawPath,
  };
}
