/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import NextEasiest from "../../src/app/NextEasiest";
import type { ChecklistEntry, CraftHaveNeed } from "../../shared/api";
import { clearBridge, installBridge } from "./completionFixtures";

afterEach(cleanup);
afterEach(clearBridge);

const part = (uniqueName: string, name: string, owned = false, icon: string | null = null) => ({
  uniqueName,
  name,
  owned,
  icon,
});

function makeEntry(over: Partial<ChecklistEntry>): ChecklistEntry {
  return {
    uniqueName: "/wf/x",
    name: "X",
    category: "warframe",
    type: "Warframe",
    isPrime: false,
    stage: "partial",
    level: 0,
    buildPrice: null,
    pinned: false,
    parts: [],
    craftRequires: [],
    icon: null,
    ...over,
  };
}

const need = (uniqueName: string, name: string, needed: number, have: number): CraftHaveNeed => ({
  uniqueName,
  name,
  icon: null,
  needed,
  have,
});

describe("NextEasiest (dashboard grid)", () => {
  it("no targets -> the everything-mastered note", () => {
    render(<NextEasiest entries={[]} onSelect={() => undefined} />);
    expect(screen.getByText("Everything is mastered.")).toBeTruthy();
    expect(screen.queryByTestId("next-easiest-grid")).toBeNull();
  });

  it("rows show art, missing parts and the quantity left on ingredients", () => {
    const ash = makeEntry({
      uniqueName: "/wf/ashprime",
      name: "Ash Prime",
      stage: "partial",
      buildPrice: 25000,
      icon: "/Lotus/x/AshPrime.png",
      parts: [
        part("/p/ap-c", "Ash Prime Chassis", true),
        part("/p/ap-n", "Ash Prime Neuroptics", false),
        part("/p/ap-s", "Ash Prime Systems", false),
      ],
      craftRequires: [
        need("/res/ferrite", "Ferrite", 1000, 1500), // stocked -> no chip
        need("/res/gallium", "Gallium", 90, 12), // short by 78 -> chip + badge
        need("/wf/ashprime", "Ash Prime", 1, 0), // self recipe row -> filtered
        need("/p/ap-n", "Ash Prime Neuroptics", 1, 0), // duplicate of a part -> filtered
      ],
    });
    render(<NextEasiest entries={[ash]} onSelect={() => undefined} />);
    const row = screen.getByTestId("target-/wf/ashprime");
    expect(within(row).getByText("Ash Prime").textContent).toBe("Ash Prime");
    expect(row.querySelector("img")?.getAttribute("src")).toContain("/Lotus/x/AshPrime.png");
    // The build price is deliberately not part of the grid (2026-12-18).
    expect(row.textContent).not.toContain("25,000");
    // Two missing blueprints + one short ingredient; the stocked resource,
    // the item's own recipe row and the duplicated component chip stay out.
    const needs = within(row).getByTestId("target-needs-/wf/ashprime");
    expect(needs.querySelectorAll("li")).toHaveLength(3);
    expect(screen.getByTestId("target-short-/wf/ashprime-/res/gallium").textContent).toBe("×78");
    expect(screen.queryByTestId("target-short-/wf/ashprime-/res/ferrite")).toBeNull();
    expect(screen.queryByTestId("target-short-/wf/ashprime-/wf/ashprime")).toBeNull();
    expect(screen.queryByTestId("target-short-/wf/ashprime-/p/ap-n")).toBeNull();
    // Tooltips carry the full story for icon-only chips.
    expect(
      needs.querySelectorAll('li[title="Ash Prime Neuroptics — blueprint not owned"]'),
    ).toHaveLength(1);
    expect(needs.querySelectorAll('li[title="Gallium — 12 of 90 owned"]')).toHaveLength(1);
  });

  it("chip tooltips list the farm locations from the drop tables", async () => {
    installBridge();
    const ash = makeEntry({
      uniqueName: "/wf/ashprime",
      name: "Ash Prime",
      parts: [part("/p/ap-n", "Ash Prime Neuroptics"), part("/p/ap-s", "Ash Prime Systems")],
      craftRequires: [need("/res/gallium", "Gallium", 90, 12)],
    });
    render(<NextEasiest entries={[ash]} onSelect={() => undefined} />);
    // The pre-fetch lands and both part tooltips grow a "Farm at:" block.
    await waitFor(() => expect(screen.getAllByTitle(/Farm at:/)).toHaveLength(2));
    // Raw attribute read keeps the exact multi-line shape (places, rotations,
    // chances) the shared formatter produces.
    expect(screen.getByTitle(/Lith A3 Relic/).getAttribute("title")).toBe(
      "Ash Prime Neuroptics — blueprint not owned\nFarm at:\n· Lith A3 Relic (Lith A3, 25.66%)",
    );
    expect(screen.getByTitle(/Baro Ki'Teer/).getAttribute("title")).toBe(
      "Ash Prime Systems — blueprint not owned\n" +
        "Farm at:\n" +
        "· Eurasia / Exterminate (rot C, 12.5%)\n" +
        "· Axi A2 Relic (Axi)\n" +
        "· Baro Ki'Teer",
    );
    // No drop rows for the resource: its tooltip stays the plain one-liner.
    expect(screen.getByTitle("Gallium — 12 of 90 owned")).toBeTruthy();
  });

  it("build price never renders; letter tile carries the name fallback", () => {
    const mag = makeEntry({
      uniqueName: "/wf/mag",
      name: "Mag",
      stage: "missing",
      buildPrice: 15000,
      parts: [part("/p/mag-c", "Mag Chassis")],
    });
    render(<NextEasiest entries={[mag]} onSelect={() => undefined} />);
    const row = screen.getByTestId("target-/wf/mag");
    expect(screen.getByTestId("target-tile-/wf/mag").textContent).toBe("M");
    expect(row.textContent).not.toContain("‡");
    expect(row.textContent).not.toContain("15,000");
  });

  it("row click asks the dashboard to open the detail popup", () => {
    const onSelect = vi.fn();
    render(<NextEasiest entries={[makeEntry({})]} onSelect={onSelect} />);
    fireEvent.click(screen.getByTestId("target-open-/wf/x"));
    expect(onSelect).toHaveBeenCalledWith("/wf/x");
  });

  it("parts all owned and ingredients stocked -> ready-to-build note", () => {
    const skana = makeEntry({
      uniqueName: "/w/skana",
      name: "Skana",
      stage: "built",
      parts: [part("/p/skana-b", "Skana Blueprint", true)],
      craftRequires: [need("/res/rubedo", "Rubedo", 1, 5)],
    });
    render(<NextEasiest entries={[skana]} onSelect={() => undefined} />);
    expect(screen.getByText("Ready to build — everything is in stock.")).toBeTruthy();
    expect(screen.queryByTestId("target-needs-/w/skana")).toBeNull();
  });

  it("nothing tracked at all -> trade-or-buy note", () => {
    const latron = makeEntry({ uniqueName: "/w/latron", name: "Latron Wraith", stage: "missing" });
    render(<NextEasiest entries={[latron]} onSelect={() => undefined} />);
    expect(screen.getByText("Nothing tracked — trade or buy.")).toBeTruthy();
  });
});
