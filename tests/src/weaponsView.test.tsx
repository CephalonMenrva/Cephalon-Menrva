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
  stage: "missing",
  level: 0,
  buildPrice: 1000 + i,
  pinned: false,
  parts: [],
}));

beforeEach(() => installBridge([...ENTRIES, ...GENERATED]));

describe("Weapons view (M4.3, virtualized)", () => {
  it("lists only weapons and renders a windowed slice of the rows", async () => {
    render(<WeaponsView />);
    const list = await screen.findByTestId("weapons-list");
    expect(screen.getByTestId("weapons-/w/skana")).toBeTruthy();
    expect(screen.queryByTestId("weapons-/wf/ash")).toBeNull();
    // windowed: early rows present, far-away rows absent until scrolled.
    expect(screen.getByTestId("weapons-/w/gen/5")).toBeTruthy();
    expect(screen.queryByTestId("weapons-/w/gen/99")).toBeNull();

    list.scrollTop = 3000;
    fireEvent.scroll(list);
    await waitFor(() => expect(screen.getByTestId("weapons-/w/gen/99")).toBeTruthy());
    expect(screen.queryByTestId("weapons-/w/gen/5")).toBeNull();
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

  it("selecting a row opens the farm detail", async () => {
    render(<WeaponsView />);
    fireEvent.click(await screen.findByTestId("select-/w/skana"));
    const detail = await screen.findByTestId("item-detail-/w/skana");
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
});
