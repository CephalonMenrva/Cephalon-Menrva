/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ChecklistEntry } from "../../shared/api";
import WeaponsView from "../../src/views/WeaponsView";
import { ENTRIES, installBridge } from "./completionFixtures";

afterEach(cleanup);

const GENERATED: ChecklistEntry[] = Array.from({ length: 100 }, (_, i) => ({
  uniqueName: `/w/gen/${i}`,
  name: `Gen ${String(i).padStart(3, "0")}`,
  category: "primary",
  type: "Rifle",
  isPrime: false,
  stage: "missing",
  level: 0,
  buildPrice: 1000 + i,
  pinned: false,
  parts: [],
  craftRequires: [],
  icon: null,
}));

const ODONATA: ChecklistEntry = {
  uniqueName: "/w/odonata",
  name: "Odonata",
  category: "archwing",
  type: "Archwing",
  isPrime: false,
  stage: "missing",
  level: 0,
  buildPrice: 25000,
  pinned: false,
  parts: [],
  craftRequires: [],
  icon: null,
};

beforeEach(() => installBridge([...ENTRIES, ...GENERATED]));

describe("Weapons view (M4.3, virtualized)", () => {
  it("renders the weapon grid and a windowed slice of the cards", async () => {
    render(<WeaponsView />);
    const grid = await screen.findByTestId("weapons-grid");
    expect(screen.getByTestId("weapons-/w/skana")).toBeTruthy();
    expect(screen.queryByTestId("weapons-/wf/ash")).toBeNull();
    // windowed (jsdom measures one column; rows 0-4 in the slice):
    expect(screen.getByTestId("weapons-/w/gen/2")).toBeTruthy();
    expect(screen.queryByTestId("weapons-/w/gen/3")).toBeNull();
    expect(screen.getByTestId("weapons-grid-spacer-bottom")).toBeTruthy();

    grid.scrollTop = 20000;
    fireEvent.scroll(grid);
    await waitFor(() => expect(screen.getByTestId("weapons-/w/gen/99")).toBeTruthy());
    expect(screen.queryByTestId("weapons-/w/gen/2")).toBeNull();
  });

  it("toolbar chips carry live stage counts (M6.5)", async () => {
    render(<WeaponsView />);
    await screen.findByTestId("weapons-grid");
    expect(screen.getByTestId("weapons-count-all").textContent).toBe("102");
    expect(screen.getByTestId("weapons-count-missing").textContent).toBe("101");
    expect(screen.getByTestId("weapons-count-built").textContent).toBe("1");
  });

  it("percent line covers the whole checklist, and search filters the list", async () => {
    render(<WeaponsView />);
    expect((await screen.findByTestId("weapons-percent")).textContent).toContain(
      "1/105 mastered overall",
    );
    fireEvent.change(screen.getByTestId("weapons-search"), { target: { value: "latron" } });
    expect(await screen.findByTestId("weapons-/w/latron")).toBeTruthy();
    expect(screen.queryByTestId("weapons-/w/gen/0")).toBeNull();
  });

  it("no matches -> empty note", async () => {
    render(<WeaponsView />);
    fireEvent.change(screen.getByTestId("weapons-search"), { target: { value: "zzzz" } });
    expect(await screen.findByText("No matches.")).toBeTruthy();
  });

  it("selecting a card opens the detail modal; ⓘ queries the item itself", async () => {
    render(<WeaponsView />);
    fireEvent.click(await screen.findByTestId("select-/w/skana"));
    const detail = await screen.findByTestId("item-detail-/w/skana");
    expect(screen.queryByTestId("farm-Skana")).toBeNull(); // collapsed until ⓘ
    fireEvent.click(screen.getByTestId("farm-info-item-/w/skana"));
    // single-blueprint item: farm board queries the item itself, no drop data.
    expect(detail.textContent).toContain("Where to farm — Skana");
    expect(detail.textContent).toContain("usually bought or traded");
  });

  it("stage filter applies inside the virtual list", async () => {
    render(<WeaponsView />);
    await screen.findByTestId("weapons-/w/gen/0");
    fireEvent.click(screen.getByTestId("weapons-stage-mastered"));
    expect(await screen.findByText("No matches.")).toBeTruthy();
  });

  it("prime chips are toggles (no All button) and carry counts (P2)", async () => {
    render(<WeaponsView />);
    await screen.findByTestId("weapons-/w/gen/0");
    expect(screen.getByTestId("weapons-prime-count-prime").textContent).toBe("0");
    expect(screen.queryByTestId("weapons-prime-all")).toBeNull();
    fireEvent.click(screen.getByTestId("weapons-prime-prime"));
    expect(await screen.findByText("No matches.")).toBeTruthy();
    // clicking the active chip toggles the filter back off
    fireEvent.click(screen.getByTestId("weapons-prime-prime"));
    expect(screen.getByTestId("weapons-/w/gen/0")).toBeTruthy();
    expect(screen.getByTestId("weapons-prime-prime").getAttribute("aria-pressed")).toBe("false");
  });

  it("hide owned checkbox removes built/mastered rows", async () => {
    render(<WeaponsView />);
    // Skana is the one built weapon in the fixture; the rest are missing.
    expect(await screen.findByTestId("weapons-/w/skana")).toBeTruthy();
    fireEvent.click(screen.getByTestId("weapons-hide-owned"));
    expect(screen.queryByTestId("weapons-/w/skana")).toBeNull();
    expect(screen.getByTestId("weapons-/w/gen/0")).toBeTruthy();
    // toggling it back restores the row
    fireEvent.click(screen.getByTestId("weapons-hide-owned"));
    expect(screen.getByTestId("weapons-/w/skana")).toBeTruthy();
  });

  it("sidebar category prop drills into one category", async () => {
    installBridge([...ENTRIES, ...GENERATED, ODONATA]);
    render(<WeaponsView weaponCategory="archwing" />);
    expect((await screen.findByTestId("weapons-heading")).textContent).toContain("Archwing");
    expect(await screen.findByTestId("weapons-/w/odonata")).toBeTruthy();
    expect(screen.queryByTestId("weapons-/w/skana")).toBeNull();
    // stage chips count only the drilled-in category
    expect(screen.getByTestId("weapons-count-all").textContent).toBe("1");
  });

  it("switching sub-tab restarts the grid at the top of the new category", async () => {
    installBridge([...ENTRIES, ...GENERATED, ODONATA]);
    const { rerender } = render(<WeaponsView weaponCategory="primary" />);
    const grid = await screen.findByTestId("weapons-grid");
    grid.scrollTop = 20000;
    fireEvent.scroll(grid);
    await waitFor(() => expect(screen.getByTestId("weapons-/w/gen/99")).toBeTruthy());

    // Drill into another sub-tab: the category must start at its top, not
    // inherit the deep scroll position from the previous category.
    rerender(<WeaponsView weaponCategory="archwing" />);
    expect((await screen.findByTestId("weapons-heading")).textContent).toContain("Archwing");
    expect(await screen.findByTestId("weapons-/w/odonata")).toBeTruthy();
    expect(screen.getByTestId("weapons-grid").scrollTop).toBe(0);
  });

  it("no category prop shows every weapon category", async () => {
    // odonata before the generated bulk so it lands inside the first window
    const frames = ENTRIES.filter((e) => e.category === "warframe");
    const guns = ENTRIES.filter((e) => e.category !== "warframe");
    installBridge([...frames, ODONATA, ...guns, ...GENERATED]);
    render(<WeaponsView />);
    expect(screen.getByTestId("weapons-heading").textContent).toBe("Weapons");
    expect(await screen.findByTestId("weapons-/w/odonata")).toBeTruthy();
    expect(screen.getByTestId("weapons-/w/skana")).toBeTruthy();
    expect(screen.queryByTestId("weapons-/wf/ash")).toBeNull(); // warframes stay out
  });

  it("M6.8: ingredient weapons carry the warning while a consumer is unmastered", async () => {
    const bridge = installBridge([...ENTRIES, ...GENERATED]);
    // Skana (built) is consumed by Latron Wraith (missing) -> badge shows;
    // Ash (mastered) also consumes Skana -> listed as done in the popup.
    // Latron Wraith consumes nothing -> stays clean.
    bridge.usage = {
      source: "bundled",
      generatedAt: "2026-12-04T00:00:00Z",
      unmapped: [],
      edges: [
        {
          ingredient: "/w/skana",
          ingredientName: "Skana",
          count: 1,
          consumer: "/w/latron",
          consumerName: "Latron Wraith",
        },
        {
          ingredient: "/w/skana",
          ingredientName: "Skana",
          count: 1,
          consumer: "/wf/ash",
          consumerName: "Ash",
        },
      ],
    };
    render(<WeaponsView />);
    expect(await screen.findByTestId("crafting-warn-/w/skana")).toBeTruthy();
    expect(screen.queryByTestId("crafting-warn-/w/latron")).toBeNull();

    // the popup lists both consuming weapons with their stages
    fireEvent.click(screen.getByTestId("select-/w/skana"));
    const usage = await screen.findByTestId("crafting-usage-/w/skana");
    expect(usage.textContent).toContain("Latron Wraith");
    expect(usage.textContent).toContain("Missing");
    expect(usage.textContent).toContain("Ash");
    expect(usage.textContent).toContain("Mastered");
  });
});
