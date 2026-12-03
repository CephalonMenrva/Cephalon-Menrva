// Fixed-height windowed list (SPEC M4.3: Weapons view virtualized).
// Plain scroll math — no ResizeObserver: height is a prop, so jsdom tests
// cover every branch deterministically.

import { useState } from "react";

interface VirtualListProps<T> {
  items: T[];
  height: number;
  rowHeight: number;
  overscan?: number;
  className?: string;
  testId?: string;
  renderItem(item: T, index: number): React.ReactElement;
}

export default function VirtualList<T>({
  items,
  height,
  rowHeight,
  overscan = 3,
  className,
  testId,
  renderItem,
}: VirtualListProps<T>): React.ReactElement {
  const [scrollTop, setScrollTop] = useState(0);
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const end = Math.min(items.length, Math.ceil((scrollTop + height) / rowHeight) + overscan);
  const visible = items.slice(start, end);
  return (
    <div
      data-testid={testId}
      className={`overflow-y-auto ${className ?? ""}`}
      style={{ height }}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    >
      <div style={{ height: items.length * rowHeight, position: "relative" }}>
        <div style={{ position: "absolute", top: start * rowHeight, width: "100%" }}>
          {visible.map((it, i) => renderItem(it, start + i))}
        </div>
      </div>
    </div>
  );
}
