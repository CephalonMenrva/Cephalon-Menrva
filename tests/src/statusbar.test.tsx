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

  // featuresToAdd.md #4: every bundled source carries its own segment (and
  // its own readiness), with the build date where the bundle records one.
  // Regression (bug report 2026-12-04): the merged "data:" label used to be
  // hardcoded "not loaded" even with the bundled DB up.
  it("data segments reflect each bundled source", () => {
    const ready = {
      itemDb: { ready: true, builtAt: "2026-12-02T00:00:00Z", entries: 761 },
      drops: { ready: true, rows: 33853 },
      relics: { ready: true, builtAt: "2026-12-02T00:00:00Z", tables: 121 },
      error: null,
    };
    const day = new Date("2026-12-02T00:00:00Z").toLocaleDateString();
    render(<StatusBar bridge="ok" db={ready} />);
    expect(screen.getByTestId("status-items").textContent).toBe(`items: 761 · ${day}`);
    expect(screen.getByTestId("status-drops").textContent).toBe("drops: 33853");
    expect(screen.getByTestId("status-relics").textContent).toBe(`relics: 121 · ${day}`);
  });

  // A corrupt item DB sets the shared error but must not mask healthy
  // drop/relic data — each segment mirrors its own source.
  it("a corrupt item DB fails only the items segment", () => {
    const day = new Date("2026-12-02T00:00:00Z").toLocaleDateString();
    render(
      <StatusBar
        bridge="ok"
        db={{
          itemDb: { ready: false, builtAt: null, entries: 0 },
          drops: { ready: true, rows: 33853 },
          relics: { ready: true, builtAt: "2026-12-02T00:00:00Z", tables: 121 },
          error: "corrupt item-db.json",
        }}
      />,
    );
    expect(screen.getByTestId("status-items").textContent).toBe("items: load failed");
    expect(screen.getByTestId("status-drops").textContent).toBe("drops: 33853");
    expect(screen.getByTestId("status-relics").textContent).toBe(`relics: 121 · ${day}`);
  });

  it("not-ready sources say not loaded, and null stamps drop the date", () => {
    render(
      <StatusBar
        bridge="ok"
        db={{
          itemDb: { ready: true, builtAt: null, entries: 761 },
          drops: { ready: false, rows: 0 },
          relics: { ready: true, builtAt: null, tables: 121 },
          error: null,
        }}
      />,
    );
    expect(screen.getByTestId("status-items").textContent).toBe("items: 761");
    expect(screen.getByTestId("status-drops").textContent).toBe("drops: not loaded");
    expect(screen.getByTestId("status-relics").textContent).toBe("relics: 121");
    cleanup();
    // item DB down without a shared error: its segment says so alone.
    render(
      <StatusBar
        bridge="ok"
        db={{
          itemDb: { ready: false, builtAt: null, entries: 0 },
          drops: { ready: true, rows: 33853 },
          relics: { ready: true, builtAt: null, tables: 121 },
          error: null,
        }}
      />,
    );
    expect(screen.getByTestId("status-items").textContent).toBe("items: not loaded");
  });

  // A malformed stamp must never crash the label — the date is simply
  // omitted (whenLabel guards); scanning keeps its own wording.
  it("shows scanning and omits the date for a malformed import stamp", () => {
    render(<StatusBar bridge="ok" inventory={{ kind: "scanning" }} />);
    expect(screen.getByTestId("status-inventory").textContent).toBe("inventory: scanning memory…");
    cleanup();
    render(
      <StatusBar
        bridge="ok"
        inventory={{ kind: "imported", items: 8, path: "x.json", at: "not-a-date" }}
      />,
    );
    expect(screen.getByTestId("status-inventory").textContent).toBe("inventory: 8 items");
  });

  it("shows imported / failed inventory status", () => {
    // featuresToAdd.md #7: the imported segment names the import date.
    const day = new Date("2026-12-03T00:00:00Z").toLocaleDateString();
    render(
      <StatusBar
        bridge="ok"
        inventory={{ kind: "imported", items: 8, path: "x.json", at: "2026-12-03T00:00:00Z" }}
      />,
    );
    expect(screen.getByTestId("status-inventory").textContent).toBe(`inventory: 8 items · ${day}`);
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
