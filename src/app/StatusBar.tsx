import type { DatabaseStatus, InventoryStatus } from "../../shared/api";
import { whenLabel } from "./whenLabel";

export type BridgeStatus = "loading" | "ok" | "no-bridge";

interface Props {
  bridge: BridgeStatus;
  version?: string;
  inventory?: InventoryStatus;
  /** Bundled-data readiness for the data segments (SPEC §6). */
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
  // featuresToAdd.md #7: name the import date so freshness is visible at a
  // glance ("inventory: 8 items · 12/22/2026").
  const when = whenLabel(inv.at);
  return when === null ? `${inv.items} items` : `${inv.items} items · ${when}`;
}

// featuresToAdd.md #4: the bundled "data:" segment used to merge every
// source into one line (and mirror only the item DB — bug report 2026-12-04
// had it hardcoded "not loaded" while the DB was in fact up). Each source
// now carries its own segment with its own readiness, plus the build date
// where the bundle records one (drop-rows.json carries no stamp).
function itemsLabel(db: DatabaseStatus | null | undefined): string {
  if (!db) return "items: not loaded";
  if (db.error !== null) return "items: load failed";
  if (!db.itemDb.ready) return "items: not loaded";
  const when = whenLabel(db.itemDb.builtAt);
  return when === null ? `items: ${db.itemDb.entries}` : `items: ${db.itemDb.entries} · ${when}`;
}

function dropsLabel(db: DatabaseStatus | null | undefined): string {
  if (!db || !db.drops.ready) return "drops: not loaded";
  return `drops: ${db.drops.rows}`;
}

function relicsLabel(db: DatabaseStatus | null | undefined): string {
  if (!db || !db.relics.ready) return "relics: not loaded";
  const when = whenLabel(db.relics.builtAt);
  return when === null ? `relics: ${db.relics.tables}` : `relics: ${db.relics.tables} · ${when}`;
}

// Bottom status bar (SPEC §3): inventory + per-source data status left, app
// status right.
export default function StatusBar({ bridge, version, inventory, db }: Props) {
  return (
    <footer
      data-testid="statusbar"
      className="flex h-8 shrink-0 items-center justify-between border-t border-bg-raised bg-bg-deep px-3 text-xs text-muted"
    >
      <span className="flex gap-4">
        <span data-testid="status-inventory">inventory: {inventoryLabel(inventory)}</span>
        <span data-testid="status-data" className="flex gap-4">
          <span data-testid="status-items">{itemsLabel(db)}</span>
          <span data-testid="status-drops">{dropsLabel(db)}</span>
          <span data-testid="status-relics">{relicsLabel(db)}</span>
        </span>
      </span>
      <span data-testid="status-app">
        {bridge === "ok" && `v${version}`}
        {bridge === "loading" && "connecting…"}
        {bridge === "no-bridge" && "no bridge"}
      </span>
    </footer>
  );
}
