// Windowed item grid (UI plan M6.5b): all math lives in gridModel.ts (pure,
// fully unit-tested); this is the scroll/measure glue, same split as
// VirtualList.tsx. Tests pass `width` explicitly — production measures with
// ResizeObserver (absent in jsdom, hence the guard).

import { useEffect, useRef, useState } from "react";
import { columnCount, spacerHeight, windowFor } from "./gridModel";

export const GRID_MIN_COL_WIDTH = 168;
export const GRID_GAP = 12;
export const GRID_CARD_HEIGHT = 170;

interface VirtualGridProps<T> {
  items: T[];
  height: number;
  testId: string;
  /** Tests only: deterministic container width (px). */
  width?: number;
  minColWidth?: number;
  gap?: number;
  cardHeight?: number;
  overscan?: number;
  renderItem(item: T, index: number): React.ReactElement;
}

export default function VirtualGrid<T>({
  items,
  height,
  testId,
  width,
  minColWidth = GRID_MIN_COL_WIDTH,
  gap = GRID_GAP,
  cardHeight = GRID_CARD_HEIGHT,
  overscan = 2,
  renderItem,
}: VirtualGridProps<T>): React.ReactElement {
  const [scrollTop, setScrollTop] = useState(0);
  const [measured, setMeasured] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (width !== undefined) return;
    const node = rootRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => setMeasured(entries[0].contentRect.width));
    ro.observe(node);
    return () => ro.disconnect();
  }, [width]);

  const cols = columnCount(width ?? measured, minColWidth, gap);
  const win = windowFor(scrollTop, height, items.length, cols, cardHeight, gap, overscan);
  const slice = items.slice(win.start, win.end);

  return (
    <div
      ref={rootRef}
      data-testid={testId}
      className="overflow-y-auto"
      style={{ height }}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    >
      <div
        className="grid"
        style={{
          gridTemplateColumns: `repeat(auto-fill, minmax(${minColWidth}px, 1fr))`,
          gap,
        }}
      >
        {win.topRows > 0 && (
          <div
            aria-hidden
            data-testid={`${testId}-spacer-top`}
            style={{
              gridColumn: "1 / -1",
              height: spacerHeight(win.topRows, cardHeight, gap),
            }}
          />
        )}
        {slice.map((item, i) => (
          <div key={win.start + i} style={{ height: cardHeight }}>
            {renderItem(item, win.start + i)}
          </div>
        ))}
        {win.bottomRows > 0 && (
          <div
            aria-hidden
            data-testid={`${testId}-spacer-bottom`}
            style={{
              gridColumn: "1 / -1",
              height: spacerHeight(win.bottomRows, cardHeight, gap),
            }}
          />
        )}
      </div>
    </div>
  );
}
