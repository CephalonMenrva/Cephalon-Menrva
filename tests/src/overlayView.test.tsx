/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type {
  AppSettings,
  OverlayEra,
  OverlayEvent,
  RelicEntry,
  RelicView,
  RelicOverlayFilter,
  WfcApi,
} from "../../shared/api";
import OverlayView from "../../src/views/OverlayView";

afterEach(cleanup);

function entry(
  id: string,
  tier: string,
  helps: string[],
  owned = true,
  pinnedRelated = false,
): RelicEntry {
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
    own: { states: {}, total: owned ? 1 : 0, anyOwned: owned },
    icon: null,
    helps: rows,
    pinnedRelated,
    rewards: rows.map((r) => ({ ...r, owned: false })),
    chanceSums: {},
  };
}

let push: (ev: OverlayEvent) => void = () => undefined;
let view: RelicView;
let overlayFilter: RelicOverlayFilter = "all";
let overlayEra: OverlayEra = "auto";
let hideCalls = 0;
const setCalls: Partial<AppSettings>[] = [];

function installApi() {
  view = {
    hasInventory: true,
    totalTables: 4,
    ownedTables: 3,
    neededTables: 3,
    byTier: [],
    entries: [
      entry("Lith A1", "Lith", ["Ash Prime Chassis"]),
      entry("Meso M1", "Meso", ["Baruuk Prime Systems"]),
      entry("Neo X2", "Neo", ["Nezha Prime Chassis"]),
      entry("Neo N1", "Neo", [], false, true), // unowned: never offered by the picker
    ],
  };
  overlayFilter = "all";
  overlayEra = "auto";
  hideCalls = 0;
  setCalls.length = 0;
  const api: Partial<WfcApi> = {
    getRelicView: async () => view,
    getSettings: async () =>
      ({ relicOverlayFilter: overlayFilter, relicOverlayEra: overlayEra }) as Partial<AppSettings> as AppSettings,
    setSettings: async (patch) => {
      setCalls.push(patch);
      if (patch.relicOverlayFilter !== undefined) overlayFilter = patch.relicOverlayFilter;
      if (patch.relicOverlayEra !== undefined) overlayEra = patch.relicOverlayEra;
      return { relicOverlayFilter: overlayFilter, relicOverlayEra: overlayEra } as AppSettings;
    },
    onOverlayEvent: (cb) => {
      push = cb;
      return () => undefined;
    },
    hideOverlay: () => {
      hideCalls++;
    },
  };
  Object.defineProperty(window, "api", { value: api, configurable: true });
}

describe("relic overlay panel (M6.3b)", () => {
  it("open event sets the tier, filters to that era, refetches the view", async () => {
    installApi();
    render(<OverlayView />);
    expect((await screen.findByTestId("overlay-tier")).textContent).toContain("tier unknown");
    expect(screen.queryByTestId("relic-Neo N1")).toBeNull(); // unowned rows stay out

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

  it("the pinned filter setting narrows the list on every open", async () => {
    installApi();
    // A pinned-related sibling so "pinned" has something to keep.
    view = {
      ...view,
      entries: [...view.entries, entry("Axi X9", "Axi", ["Gara Prime Blueprint"], true, true)],
    };
    render(<OverlayView />);
    await screen.findByTestId("relic-Lith A1"); // filter "all": every owned row
    overlayFilter = "pinned"; // the user changed it in the main window
    await act(async () => {
      push({ kind: "open", tier: null }); // opening re-reads the settings
    });
    expect(screen.queryByTestId("relic-Lith A1")).toBeNull();
    expect(screen.getByTestId("relic-Axi X9")).toBeTruthy();
  });

  it("era chips appear while the tier is unknown and lock the list", async () => {
    installApi();
    render(<OverlayView />);
    await screen.findByTestId("relic-Lith A1");
    const chips = screen.getByTestId("overlay-era-chips");
    expect(chips).toBeTruthy();
    expect(screen.getByTestId("overlay-era-auto").getAttribute("aria-checked")).toBe("true");

    fireEvent.click(screen.getByTestId("overlay-era-Neo"));
    expect(screen.getByTestId("overlay-tier").textContent).toContain("Neo fissure (set)");
    expect(screen.getByTestId("relic-Neo X2")).toBeTruthy();
    expect(screen.queryByTestId("relic-Lith A1")).toBeNull();
    expect(screen.queryByTestId("relic-Meso M1")).toBeNull();
    expect(setCalls).toContainEqual({ relicOverlayEra: "Neo" });

    fireEvent.click(screen.getByTestId("overlay-era-auto"));
    expect(screen.getByTestId("overlay-tier").textContent).toContain("tier unknown");
    expect(screen.getByTestId("relic-Lith A1")).toBeTruthy();
    expect(screen.getByTestId("relic-Meso M1")).toBeTruthy();
  });

  it("era chips hide once a mission tag provides the tier", async () => {
    installApi();
    render(<OverlayView />);
    await screen.findByTestId("overlay-tier");
    expect(screen.getByTestId("overlay-era-chips")).toBeTruthy();
    act(() => push({ kind: "open", tier: "Lith" }));
    expect(screen.queryByTestId("overlay-era-chips")).toBeNull();
  });

  it("the ✕ button asks the main process to hide the overlay", async () => {
    installApi();
    render(<OverlayView />);
    await screen.findByTestId("relic-Lith A1");
    fireEvent.click(screen.getByTestId("overlay-hide"));
    expect(hideCalls).toBe(1);
  });

  it("Esc and h hide the overlay; typing h in the search box does not", async () => {
    installApi();
    render(<OverlayView />);
    await screen.findByTestId("relic-Lith A1");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(hideCalls).toBe(1);
    fireEvent.keyDown(window, { key: "H" });
    expect(hideCalls).toBe(2);
    fireEvent.keyDown(screen.getByTestId("overlay-search"), { key: "h" });
    expect(hideCalls).toBe(2); // the search box keeps its letters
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