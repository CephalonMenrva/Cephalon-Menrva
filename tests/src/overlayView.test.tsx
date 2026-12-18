/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { OverlayEvent, RelicEntry, RelicView, WfcApi } from "../../shared/api";
import OverlayView from "../../src/views/OverlayView";

afterEach(cleanup);

function entry(id: string, tier: string, helps: string[]): RelicEntry {
  const rows = helps.map((itemName) => ({
    itemName,
    key: itemName.toLowerCase(),
    rarity: null,
    chance: null,
    chances: {},
  }));
  return {
    id,
    tier,
    table: id.split(" ")[1] ?? id,
    own: { states: {}, total: 0, anyOwned: false },
    icon: null,
    helps: rows,
    rewards: rows.map((r) => ({ ...r, owned: false })),
    chanceSums: {},
  };
}

let push: (ev: OverlayEvent) => void = () => undefined;
let view: RelicView;

function installApi() {
  view = {
    hasInventory: true,
    totalTables: 3,
    ownedTables: 0,
    neededTables: 2,
    byTier: [],
    entries: [
      entry("Lith A1", "Lith", ["Ash Prime Chassis"]),
      entry("Meso M1", "Meso", ["Baruuk Prime Systems"]),
      entry("Neo N1", "Neo", []),
    ],
  };
  const api: Partial<WfcApi> = {
    getRelicView: async () => view,
    onOverlayEvent: (cb) => {
      push = cb;
      return () => undefined;
    },
  };
  Object.defineProperty(window, "api", { value: api, configurable: true });
}

describe("relic overlay panel (M6.3b)", () => {
  it("open event sets the tier, filters to that era, refetches the view", async () => {
    installApi();
    render(<OverlayView />);
    expect((await screen.findByTestId("overlay-tier")).textContent).toContain("tier unknown");
    expect(screen.queryByTestId("relic-Neo N1")).toBeNull(); // needed-only rows

    act(() => push({ kind: "open", tier: "Lith" }));
    expect(screen.getByTestId("overlay-tier").textContent).toContain("Lith fissure");
    expect(screen.getByTestId("relic-Lith A1")).toBeTruthy();
    expect(screen.queryByTestId("relic-Meso M1")).toBeNull();

    act(() => push({ kind: "close" })); // main process hides; state untouched
    expect(screen.getByTestId("relic-Lith A1")).toBeTruthy();

    act(() => push({ kind: "open", tier: null })); // unknown tier -> every era
    expect(screen.getByTestId("relic-Meso M1")).toBeTruthy();
  });

  it("search filters rows live; empty result shows the hint", async () => {
    installApi();
    render(<OverlayView />);
    await screen.findByTestId("relic-Lith A1");
    fireEvent.change(screen.getByTestId("overlay-search"), { target: { value: "baruuk" } });
    expect(screen.queryByTestId("relic-Lith A1")).toBeNull();
    expect(screen.getByTestId("relic-Meso M1")).toBeTruthy();
    fireEvent.change(screen.getByTestId("overlay-search"), { target: { value: "nothing" } });
    expect((await screen.findByTestId("overlay-empty")).textContent).toContain(
      "Nothing still needed",
    );
  });

  it("no inventory loaded -> import hint is shown", async () => {
    installApi();
    view = { ...view, hasInventory: false };
    render(<OverlayView />);
    expect((await screen.findByTestId("overlay-no-inv")).textContent).toContain("No inventory");
  });

  it("no bridge -> renders without data, no crash", async () => {
    Object.defineProperty(window, "api", { value: undefined, configurable: true });
    render(<OverlayView />);
    expect(await screen.findByTestId("overlay-empty")).toBeTruthy();
  });
});
