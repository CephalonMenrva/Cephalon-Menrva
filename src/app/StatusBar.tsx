import type { DatabaseStatus, InventoryStatus } from "../../shared/api";

export type BridgeStatus = "loading" | "ok" | "no-bridge";

interface Props {
  bridge: BridgeStatus;
  version?: string;
  inventory?: InventoryStatus;
  /** Bundled-data readiness for the "data:" segment (SPEC §6). */
  db?: DatabaseStatus | null;
}

function inventoryLabel(inv: InventoryStatus | undefined): string {
  if (!inv || inv.kind === "none" || inv.kind === "canceled") return "not connected";
  if (inv.kind === "needs-consent") return "scan consent required";
  if (inv.kind === "scanning") return "scanning memory…";
  // Benign state, deliberately distinct from "import failed" (2026-12-10):
  // the game just is not running — sync cannot reach it, nothing is broken.
  if (inv.kind === "game-closed") return "Warframe not running";
  if (inv.kind === "error") return "import failed";
  return `${inv.items} items`;
}

// The "data:" segment used to be hardcoded "not loaded" while the bundled
// item DB was in fact up (bug report 2026-12-04) — mirror the real
// DatabaseStatus instead, same three-way split Settings shows.
function databaseLabel(db: DatabaseStatus | null | undefined): string {
  if (!db) return "not loaded";
  if (db.error !== null) return "load failed";
  if (!db.itemDb.ready) return "not loaded";
  return `${db.itemDb.entries} items`;
}

// Bottom status bar (SPEC §3): inventory + data status left, app status right.
export default function StatusBar({ bridge, version, inventory, db }: Props) {
  return (
    <footer
      data-testid="statusbar"
      className="flex h-8 shrink-0 items-center justify-between border-t border-bg-raised bg-bg-deep px-3 text-xs text-muted"
    >
      <span className="flex gap-4">
        <span data-testid="status-inventory">inventory: {inventoryLabel(inventory)}</span>
        <span data-testid="status-data">data: {databaseLabel(db)}</span>
      </span>
      <span data-testid="status-app">
        {bridge === "ok" && `v${version}`}
        {bridge === "loading" && "connecting…"}
        {bridge === "no-bridge" && "no bridge"}
      </span>
    </footer>
  );
}
