/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import StatusBar from "../../src/app/StatusBar";

afterEach(cleanup);

describe("StatusBar", () => {
  it("shows the app version when the bridge is up", () => {
    render(<StatusBar bridge="ok" version="0.0.1" />);
    expect(screen.getByTestId("status-app").textContent).toBe("v0.0.1");
  });

  it("shows connecting / no-bridge states", () => {
    const first = render(<StatusBar bridge="loading" />);
    expect(screen.getByTestId("status-app").textContent).toBe("connecting…");
    first.unmount();
    render(<StatusBar bridge="no-bridge" />);
    expect(screen.getByTestId("status-app").textContent).toBe("no bridge");
  });

  it("has inventory + data segments before the bridge reports", () => {
    render(<StatusBar bridge="ok" version="0.0.1" />);
    expect(screen.getByTestId("status-inventory").textContent).toContain("not connected");
    expect(screen.getByTestId("status-data").textContent).toContain("not loaded");
  });

  // Regression (bug report 2026-12-04): "data:" was hardcoded "not loaded"
  // even with the bundled DB up — it must mirror the real DatabaseStatus.
  it("data segment reflects the bundled database status", () => {
    const ready = {
      itemDb: { ready: true, builtAt: "2026-12-02T00:00:00Z", entries: 761 },
      drops: { ready: true, rows: 33853 },
      relics: { ready: true, tables: 121 },
      error: null,
    };
    render(<StatusBar bridge="ok" db={ready} />);
    expect(screen.getByTestId("status-data").textContent).toBe("data: 761 items");
    cleanup();
    render(<StatusBar bridge="ok" db={{ ...ready, itemDb: { ...ready.itemDb, ready: false } }} />);
    expect(screen.getByTestId("status-data").textContent).toBe("data: not loaded");
    cleanup();
    render(<StatusBar bridge="ok" db={{ ...ready, error: "corrupt item-db.json" }} />);
    expect(screen.getByTestId("status-data").textContent).toBe("data: load failed");
  });

  it("shows imported / failed inventory status", () => {
    render(
      <StatusBar
        bridge="ok"
        inventory={{ kind: "imported", items: 8, path: "x.json", at: "2026-12-03T00:00:00Z" }}
      />,
    );
    expect(screen.getByTestId("status-inventory").textContent).toBe("inventory: 8 items");
    cleanup();
    render(<StatusBar bridge="ok" inventory={{ kind: "error", message: "bad" }} />);
    expect(screen.getByTestId("status-inventory").textContent).toBe("inventory: import failed");
    cleanup();
    render(<StatusBar bridge="ok" inventory={{ kind: "canceled" }} />);
    expect(screen.getByTestId("status-inventory").textContent).toContain("not connected");
    cleanup();
    render(<StatusBar bridge="ok" inventory={{ kind: "needs-consent" }} />);
    expect(screen.getByTestId("status-inventory").textContent).toBe(
      "inventory: scan consent required",
    );
  });

  // 2026-12-10: a closed game must never read as breakage — the bar says
  // "Warframe not running" instead of the generic "import failed".
  it("shows the game-closed status distinctly from an import failure", () => {
    render(<StatusBar bridge="ok" inventory={{ kind: "game-closed" }} />);
    expect(screen.getByTestId("status-inventory").textContent).toBe(
      "inventory: Warframe not running",
    );
  });
});
