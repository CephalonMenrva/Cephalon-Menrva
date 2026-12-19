/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import VirtualGrid from "../../src/app/VirtualGrid";
import type { ChecklistEntry } from "../../shared/api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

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

  it("snaps back to the top when resetKey changes", () => {
    const gridEl = (resetKey: string) => (
      <VirtualGrid
        items={makeEntries(40)}
        height={384}
        testId="grid"
        width={700}
        minColWidth={168}
        gap={12}
        cardHeight={180}
        overscan={0}
        resetKey={resetKey}
        renderItem={(e) => <span data-testid={`item-${e.uniqueName}`}>{e.name}</span>}
      />
    );
    const { rerender } = render(gridEl("primary"));
    fireEvent.scroll(screen.getByTestId("grid"), { target: { scrollTop: 384 } });
    expect(screen.queryByTestId("item-/t/0")).toBeNull(); // deep scroll hides row 0
    expect(screen.getByTestId("grid-spacer-top")).toBeTruthy();

    rerender(gridEl("secondary"));
    expect(screen.getByTestId("item-/t/0")).toBeTruthy();
    expect(screen.queryByTestId("grid-spacer-top")).toBeNull();
    expect(screen.getByTestId("grid").scrollTop).toBe(0); // DOM scroll resets too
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

  it("omitted height -> fixed fallback viewport when unmeasured (jsdom)", () => {
    render(
      <VirtualGrid
        items={makeEntries(40)}
        testId="grid"
        width={700}
        cardHeight={180}
        gap={12}
        overscan={0}
        renderItem={(e) => <span data-testid={`item-${e.uniqueName}`}>{e.name}</span>}
      />,
    );
    // 3 cols; viewport falls back to 560px -> ceil(560/192) = 3 rows -> 9 items
    expect(screen.getByTestId("item-/t/8")).toBeTruthy();
    expect(screen.queryByTestId("item-/t/9")).toBeNull();
    expect(screen.getByTestId("grid").className).toContain("absolute inset-0");
    // edge padding keeps the status rings off the scroll-container border
    expect(screen.getByTestId("grid").className).toContain("p-1");
  });

  it("omitted height -> ResizeObserver-measured viewport fills an ultrawide window", () => {
    let cb: ((entries: { contentRect: { width: number; height: number } }[]) => void) | undefined;
    class FakeRO {
      constructor(callback: typeof cb) {
        cb = callback;
      }
      observe(): void {}
      disconnect(): void {}
    }
    vi.stubGlobal("ResizeObserver", FakeRO);
    render(
      <VirtualGrid
        items={makeEntries(40)}
        testId="grid"
        cardHeight={180}
        gap={12}
        overscan={0}
        renderItem={(e) => <span data-testid={`item-${e.uniqueName}`}>{e.name}</span>}
      />,
    );
    act(() => cb?.([{ contentRect: { width: 1476, height: 1228 } }])); // max ultrawide box
    // 1476px -> 8 cols; 1228px -> 7 rows fit but only 5 exist -> everything visible
    expect(screen.getByTestId("item-/t/39")).toBeTruthy();
    expect(screen.queryByTestId("grid-spacer-bottom")).toBeNull();
    expect(screen.getByTestId("grid").getAttribute("style")).toBeNull();
  });
});
