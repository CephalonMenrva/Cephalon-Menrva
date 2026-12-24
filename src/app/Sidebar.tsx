import { useEffect, useRef, useState } from "react";
import type { ViewName } from "../../shared/views";
import { WEAPON_CATEGORY_ORDER } from "./checklistFilters";
import { clampWidth, labelFor, type SidebarState } from "./sidebarState";
import { useUpdateStatus } from "./useUpdateStatus";

interface Props {
  current: ViewName;
  /** Active weapon category while on the Weapons view (null = all). */
  weaponCategory: string | null;
  onSelect: (view: ViewName, weaponCategory?: string | null) => void;
  state: SidebarState;
  onStateChange: (state: SidebarState) => void;
  /** Opens the About dialog (ⓘ beside the settings cog). */
  onAbout: () => void;
}

export default function Sidebar({
  current,
  weaponCategory,
  onSelect,
  state,
  onStateChange,
  onAbout,
}: Props) {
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

  // Update arrow beside the settings cog (user request, post-0.7.0): visible
  // only while the updater has something staged. Hover names the version; the
  // click walks the same flow as the Settings card — download, then restart
  // once it is downloaded. Downloading shows the percent and waits it out.
  const update = useUpdateStatus();
  const arrow =
    update?.kind === "available"
      ? {
          label: `New update available: ${update.version}`,
          run: () => void window.api?.downloadUpdate(),
          disabled: false,
        }
      : update?.kind === "downloading"
        ? {
            label: `Downloading update… ${Math.round(update.percent)}%`,
            run: undefined,
            disabled: true,
          }
        : update?.kind === "downloaded"
          ? {
              label: `Update ${update.version} ready — click to restart and install`,
              run: () => window.api?.installUpdate(),
              disabled: false,
            }
          : null;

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
        <div key={view}>
          <div className="group flex items-center gap-1">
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
            {!state.collapsed && view === "weapons" && (
              <button
                data-testid="weapon-categories-toggle"
                aria-label={
                  state.weaponsOpen ? "Collapse weapon categories" : "Expand weapon categories"
                }
                aria-expanded={state.weaponsOpen}
                className="px-1 text-xs text-muted hover:text-primary"
                onClick={() => onStateChange({ ...state, weaponsOpen: !state.weaponsOpen })}
              >
                {state.weaponsOpen ? "▾" : "▸"}
              </button>
            )}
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

          {/* Weapon categories unfold under the Weapons entry (Arsenal-style
              split). Clicking a category filters the grid; clicking Weapons
              itself resets to "all". Hidden while the sidebar is collapsed. */}
          {view === "weapons" && state.weaponsOpen && !state.collapsed && (
            <div
              data-testid="weapon-categories"
              className="my-0.5 ml-5 flex flex-col gap-0.5 border-l border-bg-raised pl-3"
            >
              {WEAPON_CATEGORY_ORDER.map((cat) => (
                <button
                  key={cat.key}
                  data-testid={`weapon-cat-${cat.key}`}
                  onClick={() => onSelect("weapons", cat.key)}
                  className={`rounded px-2 py-1 text-left text-xs ${
                    current === "weapons" && weaponCategory === cat.key
                      ? "bg-bg-surface text-accent"
                      : "text-muted hover:bg-bg-surface hover:text-primary"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      {/* Settings moved out of the reorderable list into a fixed cog at the
          bottom (kept the nav-settings test id); the ⓘ beside it opens the
          About dialog — About lives outside Settings (user request). */}
      <div className="mt-auto flex items-center gap-1">
        <button
          data-testid="nav-about"
          onClick={onAbout}
          title="About Cephalon Menrva"
          aria-label="About Cephalon Menrva"
          className="font-display flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm tracking-wide text-muted hover:bg-bg-surface hover:text-primary"
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded border border-bg-raised bg-bg-deep text-xs">
            ⓘ
          </span>
          {!state.collapsed && <span className="truncate">About</span>}
        </button>
        <button
          data-testid="nav-settings"
          onClick={() => onSelect("settings")}
          title="Settings"
          className={`font-display flex flex-1 items-center gap-3 rounded-lg px-3 py-2 text-left text-sm tracking-wide ${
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
        {arrow && (
          <button
            type="button"
            data-testid="nav-update"
            title={arrow.label}
            aria-label={arrow.label}
            disabled={arrow.disabled}
            onClick={arrow.run}
            className="rounded px-1 text-sm text-accent hover:bg-bg-surface disabled:opacity-50"
          >
            ↓
          </button>
        )}
      </div>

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
