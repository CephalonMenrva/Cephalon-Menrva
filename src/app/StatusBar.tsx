export type BridgeStatus = "loading" | "ok" | "no-bridge";

interface Props {
  bridge: BridgeStatus;
  version?: string;
}

// Bottom status bar (SPEC §3): inventory + data status left, app status right.
// Inventory/DB segments get wired in M2/M3; they render as "not connected" until then.
export default function StatusBar({ bridge, version }: Props) {
  return (
    <footer
      data-testid="statusbar"
      className="flex h-8 shrink-0 items-center justify-between border-t border-bg-raised bg-bg-deep px-3 text-xs text-muted"
    >
      <span className="flex gap-4">
        <span data-testid="status-inventory">inventory: not connected</span>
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
