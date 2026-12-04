/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import VirtualGrid from "../../src/app/VirtualGrid";
import type { ChecklistEntry } from "../../shared/api";

afterEach(cleanup);

function makeEntries(n: number): ChecklistEntry[] {
  return Array.from({ length: n }, (_, i): ChecklistEntry => ({
    uniqueName: `/t/${i}`,
    name: `Item ${i}`,
    category: "warframe",
    type: "Warframe",
    stage: "missing",
    level: 0,
    buildPrice: null,
    pinned: false,
    parts: [],
    icon: null,
  }));
}

const renderGrid = (items: ChecklistEntry[]): void => {
  render(
    <VirtualGrid
      items={items}
      height={384}
      testId="grid"
      width={700}
      minColWidth={168}
      gap={12}
      cardHeight={180}
      overscan={0}
      renderItem={(e) => <span data-testid={`item-${e.uniqueName}`}>{e.name}</span>}
    />,
  );
};

describe("VirtualGrid", () => {
  it("lays out columns from width and renders only the visible window", () => {
    renderGrid(makeEntries(40));
    // 700px -> 3 cols; pitch 192, viewport 384 -> rows 0-1 visible (no overscan)
    expect(screen.getByTestId("grid")).toBeTruthy();
    expect(screen.queryByTestId("item-/t/8")).toBeNull(); // row 3 not rendered
    expect(screen.getByTestId("item-/t/5")).toBeTruthy();
    expect(screen.getByTestId("grid-spacer-bottom").getAttribute("style")).toContain(
      "height: 2292px;", // 14 total rows, 12 hidden: 12*192-12
    );
    expect(screen.queryByTestId("grid-spacer-top")).toBeNull();
  });

  it("scrolling moves the window and shows the top spacer", () => {
    renderGrid(makeEntries(40));
    fireEvent.scroll(screen.getByTestId("grid"), { target: { scrollTop: 384 } });
    expect(screen.queryByTestId("item-/t/5")).toBeNull();
    expect(screen.getByTestId("item-/t/11")).toBeTruthy();
    expect(screen.queryByTestId("item-/t/12")).toBeNull();
    expect(screen.getByTestId("grid-spacer-top").getAttribute("style")).toContain(
      "height: 372px;", // 2 hidden rows: 2*192-12
    );
  });

  it("renders every item when the window covers the grid (no spacers)", () => {
    renderGrid(makeEntries(5));
    expect(screen.getByTestId("item-/t/4")).toBeTruthy();
    expect(screen.queryByTestId("grid-spacer-top")).toBeNull();
    expect(screen.queryByTestId("grid-spacer-bottom")).toBeNull();
  });

  it("empty items render no cards and no spacers", () => {
    renderGrid([]);
    expect(screen.queryAllByTestId(/^item-/)).toHaveLength(0);
    expect(screen.queryByTestId("grid-spacer-bottom")).toBeNull();
  });

  it("falls back to one column when no width is known (no ResizeObserver in jsdom)", () => {
    render(
      <VirtualGrid
        items={makeEntries(40)}
        height={384}
        testId="grid"
        cardHeight={180}
        gap={12}
        overscan={0}
        renderItem={(e) => <span data-testid={`item-${e.uniqueName}`}>{e.name}</span>}
      />,
    );
    expect(screen.getByTestId("item-/t/1")).toBeTruthy(); // 2 rows fit -> index 1 visible
    expect(screen.queryByTestId("item-/t/2")).toBeNull(); // single column
  });
});
