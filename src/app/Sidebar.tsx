import { useEffect, useRef, useState } from "react";
import type { ViewName } from "../../shared/views";
import { clampWidth, labelFor, type SidebarState } from "./sidebarState";

interface Props {
  current: ViewName;
  onSelect: (view: ViewName) => void;
  state: SidebarState;
  onStateChange: (state: SidebarState) => void;
}

export default function Sidebar({ current, onSelect, state, onStateChange }: Props) {
  const [resizing, setResizing] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Drag-to-resize handle between sidebar and content (SPEC §3: 180-420px).
  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: MouseEvent) => {
      onStateChange({ ...stateRef.current, width: clampWidth(e.clientX) });
    };
    const onUp = () => setResizing(false);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [resizing, onStateChange]);

  const move = (view: ViewName, delta: number) => {
    const order = [...state.order];
    const from = order.indexOf(view);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    onStateChange({ ...state, order });
  };

  const width = state.collapsed ? 56 : state.width;

  return (
    <nav
      data-testid="sidebar"
      className="relative flex shrink-0 flex-col gap-1 bg-bg-base p-2"
      style={{ width }}
    >
      <div className="mb-1 flex justify-end">
        <button
          aria-label={state.collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="rounded px-2 text-muted hover:bg-bg-raised hover:text-primary"
          onClick={() => onStateChange({ ...state, collapsed: !state.collapsed })}
        >
          {state.collapsed ? "»" : "«"}
        </button>
      </div>

      {state.order.map((view) => (
        <div key={view} className="group flex items-center gap-1">
          <button
            data-testid={`nav-${view}`}
            onClick={() => onSelect(view)}
            className={`font-display flex flex-1 items-center gap-3 rounded-lg px-3 py-2 text-left text-sm tracking-wide ${
              current === view
                ? "bg-bg-surface text-accent"
                : "text-muted hover:bg-bg-surface hover:text-primary"
            }`}
            title={labelFor(view)}
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded border border-bg-raised bg-bg-deep text-xs">
              {labelFor(view).slice(0, 1)}
            </span>
            {!state.collapsed && <span className="truncate">{labelFor(view)}</span>}
          </button>
          {!state.collapsed && (
            <span className="hidden flex-col group-hover:flex">
              <button
                aria-label={`Move ${view} up`}
                className="text-xs text-muted hover:text-primary"
                onClick={() => move(view, -1)}
              >
                ▲
              </button>
              <button
                aria-label={`Move ${view} down`}
                className="text-xs text-muted hover:text-primary"
                onClick={() => move(view, 1)}
              >
                ▼
              </button>
            </span>
          )}
        </div>
      ))}

      {/* Settings moved out of the reorderable list into a fixed cog at the
          bottom (kept the nav-settings test id). */}
      <button
        data-testid="nav-settings"
        onClick={() => onSelect("settings")}
        title="Settings"
        className={`font-display mt-auto flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm tracking-wide ${
          current === "settings"
            ? "bg-bg-surface text-accent"
            : "text-muted hover:bg-bg-surface hover:text-primary"
        }`}
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded border border-bg-raised bg-bg-deep text-xs">
          ⚙
        </span>
        {!state.collapsed && <span className="truncate">Settings</span>}
      </button>

      <div
        data-testid="sidebar-resize-handle"
        className="absolute top-0 bottom-0 z-10 w-1 cursor-col-resize hover:bg-accent/40"
        style={{ left: width - 2, WebkitAppRegion: "no-drag" } as React.CSSProperties}
        onMouseDown={() => setResizing(true)}
        title="Drag to resize"
      />
    </nav>
  );
}
