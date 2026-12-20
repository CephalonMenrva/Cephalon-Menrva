/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import RelicsView from "../../src/views/RelicsView";
import type { RelicView, WfcApi } from "../../shared/api";

afterEach(cleanup);

const reward = (itemName: string, rarity: string | null = null, chance: number | null = null) => ({
  itemName,
  key: itemName.toLowerCase(),
  rarity,
  chance,
  chances: {},
});

const VIEW: RelicView = {
  hasInventory: true,
  totalTables: 4,
  ownedTables: 2,
  neededTables: 2,
  byTier: [
    { tier: "Axi", total: 1, owned: 1 },
    { tier: "Lith", total: 2, owned: 1 },
    { tier: "Vetra", total: 1, owned: 0 }, // unknown tier -> default styling
  ],
  entries: [
    {
      id: "Axi A1",
      tier: "Axi",
      table: "A1",
      own: {
        states: { Exceptional: 1, Intact: 3, Flawless: 0, Radiant: 0 },
        total: 4,
        anyOwned: true,
      },
      icon: "/art/E.png",
      helps: [
        reward("Ash Prime Neuroptics", "Rare", 13.5),
        reward("Ash Prime Chassis"),
        reward("Ash Prime Systems"),
        reward("Braton Prime Stock"),
      ], // 4 -> "+1 more"
      // Full drop list: the four still needed plus one already owned.
      rewards: [
        reward("Ash Prime Neuroptics", "Rare", 13.5),
        reward("Ash Prime Chassis"),
        reward("Ash Prime Systems"),
        reward("Braton Prime Stock"),
        { ...reward("Braton Prime Receiver", "Common", 15.25), owned: true },
      ],
      pinnedRelated: false,
      chanceSums: {},
    },
    {
      id: "Lith M1",
      tier: "Lith",
      table: "M1",
      own: { states: {}, total: 0, anyOwned: false },
      icon: null, // variant-less table: no art anywhere
      helps: [reward("Valkyr Prime Systems")],
      rewards: [reward("Valkyr Prime Systems")],
      pinnedRelated: false,
      chanceSums: {},
    },
    {
      id: "Lith B2",
      tier: "Lith",
      table: "B2",
      own: { states: { Intact: 2 }, total: 2, anyOwned: true },
      icon: "/art/B2.png",
      helps: [],
      rewards: [{ ...reward("Braton Prime Stock", "Uncommon", 25), owned: true }],
      pinnedRelated: false,
      chanceSums: {},
    },
    {
      id: "Vetra Z9",
      tier: "Vetra", // not in TIER_CLASS/TIER_TEXT -> muted fallbacks
      table: "Z9",
      own: { states: { Golden: 5 }, total: 5, anyOwned: true }, // unknown state -> "?" letter
      icon: null,
      helps: [],
      rewards: [], // no drop data at all -> popup shows its note
      pinnedRelated: false,
      chanceSums: {},
    },
  ],
};

let viewPayload: RelicView | null = VIEW;
let relicFailure: string | null = null;
let relicCalls = 0;
let statusListeners: (() => void)[] = [];

function installBridge() {
  viewPayload = VIEW;
  relicFailure = null;
  relicCalls = 0;
  statusListeners = [];
  const api: Partial<WfcApi> = {
    getRelicView: async () => {
      relicCalls++;
      if (relicFailure !== null) throw new Error(relicFailure);
      return viewPayload as RelicView;
    },
    getDropSources: async (name) =>
      name === "Axi A1 Relic"
        ? [
            {
              itemName: "Axi A1 Relic",
              key: "axi a1 relic",
              rarity: "Rare",
              chance: 8.33,
              rotation: "A",
              place: "Tethys / Defense",
              gameMode: "Defense",
              enemyName: null,
              relicTier: null,
              relicName: null,
              source: "mission",
            },
          ]
        : [],
    onInventoryStatus: (cb) => {
      const wrapped = () => cb({ kind: "none" });
      statusListeners.push(wrapped);
      return () => statusListeners.splice(statusListeners.indexOf(wrapped), 1);
    },
  };
  Object.defineProperty(window, "api", { value: api, configurable: true });
}

const row = (id: string) => screen.queryByTestId(`relic-${id}`);

describe("Relics view (M6.1c)", () => {
  beforeEach(installBridge);

  it("summary line, tier counters and tiles render", async () => {
    render(<RelicsView />);
    expect((await screen.findByTestId("relics-summary")).textContent).toContain(
      "2/4 relic tables owned",
    );
    expect(screen.getByTestId("relics-tiers").textContent).toContain("Axi 1/1");
    expect(screen.getByTestId("relics-grid")).toBeTruthy();
    // Art: relics with an icon show it; variant-less Lith M1 keeps the text fallback.
    expect(screen.getByTestId("relic-tile-Axi A1").querySelector("img")).toBeTruthy();
    expect(screen.getByTestId("relic-tile-Lith M1").textContent).toBe("M1");
    expect(screen.getByTestId("relic-needed-Axi A1").textContent).toBe("4");
    expect(row("Axi A1")).toBeTruthy();
    expect(row("Lith M1")).toBeTruthy();
  });

  it("owned counts use compact state letters; needed list truncates", async () => {
    render(<RelicsView />);
    await screen.findByTestId("relic-Axi A1");
    expect(screen.getByTestId("relic-own-Axi A1").textContent).toBe("E1 · I3");
    expect(screen.getByTestId("relic-helps-Axi A1").textContent).toContain("Ash Prime Systems");
    expect(screen.getByTestId("relic-helps-Axi A1").textContent).toContain("+1 more");
    expect(screen.getByTestId("relic-helps-Axi A1").textContent).not.toContain(
      "Braton Prime Stock",
    );
    // unknown tier state falls back to "?" letters
    expect(screen.getByTestId("relic-own-Vetra Z9").textContent).toBe("?5");
  });

  it("not-owned relics say so and unhelped rows have no helps testid", async () => {
    render(<RelicsView />);
    await screen.findByTestId("relic-Lith M1");
    expect(screen.getByTestId("relic-own-Lith M1").textContent).toBe("not owned");
    expect(screen.queryByTestId("relic-helps-Lith B2")).toBeNull();
  });

  it("filters partition the grid", async () => {
    render(<RelicsView />);
    await screen.findByTestId("relic-Axi A1");
    fireEvent.click(screen.getByTestId("relics-filter-needed"));
    await waitFor(() => expect(row("Lith B2")).toBeNull());
    expect(row("Axi A1")).toBeTruthy();

    fireEvent.click(screen.getByTestId("relics-filter-owned"));
    await waitFor(() => expect(row("Lith M1")).toBeNull());
    expect(row("Lith B2")).toBeTruthy();

    fireEvent.click(screen.getByTestId("relics-filter-missing"));
    await waitFor(() => expect(row("Axi A1")).toBeNull());
    expect(row("Lith M1")).toBeTruthy();
  });

  it("search matches table ids and reward names", async () => {
    render(<RelicsView />);
    await screen.findByTestId("relic-Axi A1");
    fireEvent.change(screen.getByTestId("relics-search"), { target: { value: "valkyr" } });
    await waitFor(() => expect(row("Axi A1")).toBeNull());
    expect(row("Lith M1")).toBeTruthy();

    fireEvent.change(screen.getByTestId("relics-search"), { target: { value: "z9" } });
    await waitFor(() => expect(row("Lith M1")).toBeNull());
    expect(row("Vetra Z9")).toBeTruthy();

    // Owned rewards are searchable too — finding which relic still drops
    // something you've already mastered is a legit lookup.
    fireEvent.change(screen.getByTestId("relics-search"), { target: { value: "receiver" } });
    await waitFor(() => expect(row("Lith M1")).toBeNull());
    expect(row("Axi A1")).toBeTruthy();
  });

  it("no matches -> empty note", async () => {
    render(<RelicsView />);
    await screen.findByTestId("relic-Axi A1");
    fireEvent.change(screen.getByTestId("relics-search"), { target: { value: "zzzz" } });
    expect(await screen.findByTestId("relics-empty")).toBeTruthy();
  });

  it("no inventory -> guidance copy instead of counts", async () => {
    viewPayload = { ...VIEW, hasInventory: false, ownedTables: 0 };
    render(<RelicsView />);
    expect((await screen.findByTestId("relics-summary")).textContent).toContain(
      "No inventory loaded",
    );
  });

  it("load failure shows the error instead of an endless spinner", async () => {
    // Regression guard for packaged builds that shipped without relics.json:
    // the view must say what went wrong, not spin on "Loading relics…".
    relicFailure = "relics.json not found (looked in: C:\\app)";
    render(<RelicsView />);
    const err = await screen.findByTestId("relics-error");
    expect(err.textContent).toContain("relics.json not found");
    expect(screen.queryByTestId("relics-grid")).toBeNull();
    expect(screen.queryByText("Loading relics…")).toBeNull();
  });

  it("re-fetches when the inventory status changes", async () => {
    render(<RelicsView />);
    await screen.findByTestId("relic-Axi A1");
    expect(relicCalls).toBe(1);
    for (const l of statusListeners) l();
    await waitFor(() => expect(relicCalls).toBe(2));
  });

  it("row click opens the relic popup; ⓘ expands its drop missions", async () => {
    render(<RelicsView />);
    fireEvent.click(await screen.findByTestId("relic-Axi A1"));
    const detail = await screen.findByTestId("relic-detail-Axi A1");
    expect(screen.getByTestId("relic-detail-own-Axi A1").textContent).toBe("E 1 · I 3");
    // Relic art rides through the wfc-icon cache scheme.
    expect(detail.querySelector("img")?.getAttribute("src")).toBe("wfc-icon://static/art/E.png");
    // Full drop list (the row truncates, the popup does not) with odds.
    expect(detail.textContent).toContain("Braton Prime Stock");
    expect(detail.textContent).toContain("Rare");
    expect(detail.textContent).toContain("13.5% (Intact)");
    // ...and the already-owned reward rides along with its ✓ indicator.
    expect(detail.textContent).toContain("Braton Prime Receiver");
    expect(screen.getByTestId("relic-owned-Axi A1-braton prime receiver").textContent).toBe(
      "✓ owned",
    );
    // Mission locations expand only behind the ⓘ button (lazy IPC fetch).
    expect(screen.queryByTestId("relic-farm-Axi A1")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByTestId("relic-info-Axi A1"));
      await new Promise((r) => setTimeout(r, 0));
    });
    const farm = await screen.findByTestId("relic-farm-Axi A1");
    await waitFor(() => expect(farm.textContent).toContain("Tethys / Defense"));
    expect(farm.textContent).toContain("Rotation A");
    expect(farm.textContent).toContain("8.33%");
    fireEvent.click(screen.getByTestId("relic-detail-close-Axi A1"));
    await waitFor(() => expect(screen.queryByTestId("relic-detail-Axi A1")).toBeNull());
  });

  it("vaulted relic popup says it is not currently dropping", async () => {
    render(<RelicsView />);
    fireEvent.click(await screen.findByTestId("relic-Lith M1"));
    const detail = await screen.findByTestId("relic-detail-Lith M1");
    expect(screen.getByTestId("relic-detail-own-Lith M1").textContent).toBe("not owned");
    expect(detail.querySelector("img")).toBeNull(); // no art -> no img at all
    await act(async () => {
      fireEvent.click(screen.getByTestId("relic-info-Lith M1"));
      await new Promise((r) => setTimeout(r, 0));
    });
    const farm = await screen.findByTestId("relic-farm-Lith M1");
    await waitFor(() => expect(farm.textContent).toContain("vaulted"));
  });

  it("popup for a relic with no drop data and unknown tier still renders", async () => {
    render(<RelicsView />);
    fireEvent.click(await screen.findByTestId("relic-Vetra Z9"));
    const detail = await screen.findByTestId("relic-detail-Vetra Z9");
    expect(detail.textContent).toContain("No drop data recorded for this relic.");
  });
});
