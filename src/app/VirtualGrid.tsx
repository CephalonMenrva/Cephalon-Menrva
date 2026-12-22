// Windowed item grid (UI plan M6.5b; ultrawide fix): all math lives in
// gridModel.ts (pure, fully unit-tested); this is the scroll/measure glue,
// same split as VirtualList.tsx. Tests pass `width`/`height` explicitly —
// production omits `height` and measures the container with a ResizeObserver
// (absent in jsdom, hence the fallback), so the grid fills the whole window
// on tall/ultrawide screens instead of stopping at a fixed band.

import { useEffect, useRef, useState } from "react";
import { columnCount, spacerHeight, windowFor } from "./gridModel";

export const GRID_MIN_COL_WIDTH = 168;
export const GRID_GAP = 12;
export const GRID_CARD_HEIGHT = 190;
/** Pre-measure / no-ResizeObserver fallback viewport when `height` is omitted. */
export const GRID_FALLBACK_HEIGHT = 560;

interface VirtualGridProps<T> {
  items: T[];
  /**
   * Fixed viewport height (px). Omit in production: the grid then fills its
   * parent (`relative` + sized, e.g. `flex-1 min-h-0`) and scales with the
   * window — column *and* row counts grow on ultrawide monitors.
   */
  height?: number;
  testId: string;
  /** Tests only: deterministic container width (px). */
  width?: number;
  minColWidth?: number;
  gap?: number;
  cardHeight?: number;
  overscan?: number;
  /**
   * Scroll-reset trigger: when this value changes, the grid snaps back to
   * the top. Used when the list underneath swaps wholesale (weapon sub-tab
   * drill-in) so a deep scroll in one category never carries into the next.
   */
  resetKey?: string;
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
  resetKey,
  renderItem,
}: VirtualGridProps<T>): React.ReactElement {
  const [scrollTop, setScrollTop] = useState(0);
  const [measured, setMeasured] = useState({ width: 0, height: 0 });
  const rootRef = useRef<HTMLDivElement>(null);

  // resetKey change = a new list under the same grid (weapon sub-tab
  // drill-in): snap both the windowed state and the DOM scroll back to the
  // top so a deep scroll never carries into the next category.
  // The first (mount) run is skipped: a fresh node is already at the top,
  // and the delayed passive-effect flush could otherwise stomp a scroll
  // applied between commit and effect (test flake captured 2026-12-22:
  // MutationObserver resolves findByTestId as a microtask, ahead of
  // React's scheduler macrotask, so the mount write landed ~4 ms late).
  const lastResetKey = useRef(resetKey);
  useEffect(() => {
    if (lastResetKey.current === resetKey) return;
    lastResetKey.current = resetKey;
    setScrollTop(0);
    if (rootRef.current) rootRef.current.scrollTop = 0;
  }, [resetKey]);

  useEffect(() => {
    if (width !== undefined) return;
    const node = rootRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const box = entries[0].contentRect;
      setMeasured({ width: box.width, height: box.height });
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, [width]);

  const cols = columnCount(width ?? measured.width, minColWidth, gap);
  const viewportHeight = height ?? (measured.height || GRID_FALLBACK_HEIGHT);
  const win = windowFor(scrollTop, viewportHeight, items.length, cols, cardHeight, gap, overscan);
  const slice = items.slice(win.start, win.end);

  return (
    <div
      ref={rootRef}
      data-testid={testId}
      // Explicit height -> fixed band (tests); omitted -> stretch to the
      // sized `relative` parent, so the grid grows with the window.
      // p-1: breathing room so the status rings on edge cards are never
      // clipped by the scroll container.
      className={`overflow-y-auto p-1 ${height === undefined ? "absolute inset-0" : ""}`}
      style={height === undefined ? undefined : { height }}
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
