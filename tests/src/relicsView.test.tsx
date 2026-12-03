/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import RelicsView from "../../src/views/RelicsView";
import type { RelicView, WfcApi } from "../../shared/api";

afterEach(cleanup);

const reward = (itemName: string) => ({
  itemName,
  key: itemName.toLowerCase(),
  rarity: null,
  chance: null,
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
      helps: [
        reward("Ash Prime Neuroptics"),
        reward("Ash Prime Chassis"),
        reward("Ash Prime Systems"),
        reward("Braton Prime Stock"),
      ], // 4 -> "+1 more"
    },
    {
      id: "Lith M1",
      tier: "Lith",
      table: "M1",
      own: { states: {}, total: 0, anyOwned: false },
      helps: [reward("Valkyr Prime Systems")],
    },
    {
      id: "Lith B2",
      tier: "Lith",
      table: "B2",
      own: { states: { Intact: 2 }, total: 2, anyOwned: true },
      helps: [],
    },
    {
      id: "Vetra Z9",
      tier: "Vetra", // not in TIER_CLASS/TIER_TEXT -> muted fallbacks
      table: "Z9",
      own: { states: { Golden: 5 }, total: 5, anyOwned: true }, // unknown state -> "?" letter
      helps: [],
    },
  ],
};

let viewPayload: RelicView | null = VIEW;
let relicCalls = 0;
let statusListeners: (() => void)[] = [];

function installBridge() {
  viewPayload = VIEW;
  relicCalls = 0;
  statusListeners = [];
  const api: Partial<WfcApi> = {
    getRelicView: async () => {
      relicCalls++;
      return viewPayload as RelicView;
    },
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

  it("summary line, tier counters and rows render", async () => {
    render(<RelicsView />);
    expect((await screen.findByTestId("relics-summary")).textContent).toContain(
      "2/4 relic tables owned",
    );
    expect(screen.getByTestId("relics-tiers").textContent).toContain("Axi 1/1");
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

  it("re-fetches when the inventory status changes", async () => {
    render(<RelicsView />);
    await screen.findByTestId("relic-Axi A1");
    expect(relicCalls).toBe(1);
    for (const l of statusListeners) l();
    await waitFor(() => expect(relicCalls).toBe(2));
  });
});
