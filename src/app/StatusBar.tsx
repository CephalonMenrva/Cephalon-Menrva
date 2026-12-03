import type { InventoryStatus } from "../../shared/api";

export type BridgeStatus = "loading" | "ok" | "no-bridge";

interface Props {
  bridge: BridgeStatus;
  version?: string;
  inventory?: InventoryStatus;
}

function inventoryLabel(inv: InventoryStatus | undefined): string {
  if (!inv || inv.kind === "none" || inv.kind === "canceled") return "not connected";
  if (inv.kind === "needs-consent") return "scan consent required";
  if (inv.kind === "error") return "import failed";
  return `${inv.items} items`;
}

// Bottom status bar (SPEC §3): inventory + data status left, app status right.
export default function StatusBar({ bridge, version, inventory }: Props) {
  return (
    <footer
      data-testid="statusbar"
      className="flex h-8 shrink-0 items-center justify-between border-t border-bg-raised bg-bg-deep px-3 text-xs text-muted"
    >
      <span className="flex gap-4">
        <span data-testid="status-inventory">inventory: {inventoryLabel(inventory)}</span>
        <span data-testid="status-data">data: not loaded</span>
      </span>
      <span data-testid="status-app">
        {bridge === "ok" && `v${version}`}
        {bridge === "loading" && "connecting…"}
        {bridge === "no-bridge" && "no bridge"}
      </span>
    </footer>
  );
}
