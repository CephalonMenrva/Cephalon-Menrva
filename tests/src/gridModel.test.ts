// gridModel pure math (UI plan M6.5a): column count, window slice, spacers.

import { describe, expect, it } from "vitest";
import { columnCount, spacerHeight, windowFor } from "../../src/app/gridModel";

describe("columnCount", () => {
  // CSS track math: n = floor((width + gap) / (minCol + gap))
  it("mirrors repeat(auto-fill, minmax()) track math", () => {
    expect(columnCount(168, 168, 12)).toBe(1);
    expect(columnCount(347, 168, 12)).toBe(1); // 168+12+167 -> still one 168 track
    expect(columnCount(348, 168, 12)).toBe(2);
    expect(columnCount(700, 168, 12)).toBe(3);
    expect(columnCount(2000, 168, 12)).toBe(11);
  });

  it("never returns less than 1 for degenerate inputs", () => {
    expect(columnCount(0, 168, 12)).toBe(1);
    expect(columnCount(-50, 168, 12)).toBe(1);
    expect(columnCount(700, 0, 12)).toBe(1);
    expect(columnCount(700, -1, 12)).toBe(1);
  });
});

describe("windowFor", () => {
  // pitch = cardHeight + gap = 180 + 12 = 192
  it("empty grids window to nothing", () => {
    expect(windowFor(0, 560, 0, 4, 180, 12, 4)).toEqual({
      start: 0,
      end: 0,
      topRows: 0,
      bottomRows: 0,
      totalRows: 0,
    });
  });

  it("counts rows at ceil(count/cols)", () => {
    expect(windowFor(0, 100, 5, 3, 180, 12, 0).totalRows).toBe(2);
    expect(windowFor(0, 100, 6, 3, 180, 12, 0).totalRows).toBe(2);
  });

  it("at scroll 0 no rows are hidden above; enough rows cover the viewport", () => {
    const w = windowFor(0, 384, 40, 4, 180, 12, 0); // viewport fits 2 rows
    expect(w).toEqual({ start: 0, end: 8, topRows: 0, bottomRows: 8, totalRows: 10 });
  });

  it("mid-scroll slices by pitch and pads both sides", () => {
    const w = windowFor(192 * 5, 192 * 2, 40, 4, 180, 12, 0);
    expect(w).toEqual({ start: 20, end: 28, topRows: 5, bottomRows: 3, totalRows: 10 });
  });

  it("extends the slice by overscan rows", () => {
    const w = windowFor(192 * 5, 192 * 2, 40, 4, 180, 12, 2);
    expect(w).toEqual({ start: 12, end: 36, topRows: 3, bottomRows: 1, totalRows: 10 });
  });

  it("clamps overscan at the bottom edge", () => {
    const w = windowFor(192 * 8, 192 * 2, 40, 4, 180, 12, 3);
    expect(w).toEqual({ start: 20, end: 40, topRows: 5, bottomRows: 0, totalRows: 10 });
  });

  it("clamps end to count on ragged last rows", () => {
    const w = windowFor(192 * 9, 192 * 2, 38, 4, 180, 12, 0);
    expect(w.start).toBe(36);
    expect(w.end).toBe(38); // last row only holds 2 items
    expect(w.bottomRows).toBe(0);
  });

  it("treats <1 column counts as 1", () => {
    expect(windowFor(0, 100, 3, 0, 100, 12, 0).totalRows).toBe(3);
    expect(windowFor(0, 100, 3, -2, 100, 12, 0).totalRows).toBe(3);
  });
});

describe("spacerHeight", () => {
  it("zero rows -> zero height", () => {
    expect(spacerHeight(0, 180, 12)).toBe(0);
    expect(spacerHeight(-3, 180, 12)).toBe(0);
  });

  it("n rows stand in for n * pitch minus the grid-provided gap", () => {
    expect(spacerHeight(1, 180, 12)).toBe(180);
    expect(spacerHeight(5, 180, 12)).toBe(5 * 192 - 12);
  });

  it("total windowed height matches the unwindowed grid", () => {
    // grid of 10 rows, window rows 5..7: top spacer + 3 cards + bottom spacer + 4 gaps
    const card = 180;
    const gap = 12;
    const total =
      spacerHeight(5, card, gap) + // rows 0-4
      gap +
      3 * card +
      2 * gap + // 3 visible rows + internal gaps
      gap +
      spacerHeight(2, card, gap); // rows 8-9
    expect(total).toBe(10 * card + 9 * gap);
  });
});
