// Pure grid-windowing math (UI plan M6.5a; consumed by VirtualGrid in 6.5b).
// Math lives here so jsdom tests cover every branch deterministically —
// same policy as checklistFilters.ts / VirtualList.tsx.

export interface GridWindow {
  /** Index of the first visible item. */
  start: number;
  /** Exclusive end index of the visible slice. */
  end: number;
  /** Spacer rows to render before the slice (0 = no spacer). */
  topRows: number;
  /** Spacer rows to render after the slice (keeps scroll height truthful). */
  bottomRows: number;
  totalRows: number;
}

/**
 * Column count produced by `repeat(auto-fill, minmax(minColWidth, 1fr))`
 * with `gap` at the given container width (mirrors the CSS track math).
 */
export function columnCount(width: number, minColWidth: number, gap: number): number {
  if (width <= 0 || minColWidth <= 0) return 1;
  return Math.max(1, Math.floor((width + gap) / (minColWidth + gap)));
}

/**
 * Visible-item window for a fixed-cardHeight grid: row pitch is
 * cardHeight + gap; `topRows` spacer rows pad the scrolled-past area.
 */
export function windowFor(
  scrollTop: number,
  height: number,
  count: number,
  cols: number,
  cardHeight: number,
  gap: number,
  overscan: number,
): GridWindow {
  const columns = Math.max(1, Math.floor(cols));
  const pitch = Math.max(1, cardHeight + gap);
  const totalRows = Math.ceil(count / columns);
  if (totalRows === 0) return { start: 0, end: 0, topRows: 0, bottomRows: 0, totalRows: 0 };
  const top = Math.max(0, Math.floor(scrollTop / pitch) - overscan);
  const bottom = Math.min(totalRows, Math.ceil((scrollTop + height) / pitch) + overscan);
  return {
    start: Math.min(count, top * columns),
    end: Math.min(count, bottom * columns),
    topRows: top,
    bottomRows: totalRows - bottom,
    totalRows,
  };
}

/**
 * Height for a spacer standing in for `rows` hidden grid rows (top or
 * bottom). One grid gap is supplied by the grid layout itself, so the
 * element is `rows * pitch - gap` tall — visible rows then land at the
 * same scroll offsets as the unwindowed grid.
 */
export function spacerHeight(rows: number, cardHeight: number, gap: number): number {
  if (rows <= 0) return 0;
  return rows * (cardHeight + gap) - gap;
}
