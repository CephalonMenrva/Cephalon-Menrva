import type { ViewName } from "../../shared/views";
import { VIEW_LABELS, VIEW_NAMES } from "../../shared/views";
import { readStoredJson, writeStorage } from "../lib/persistence";

export type SidebarState = {
  width: number;
  collapsed: boolean;
  order: ViewName[];
  /** Weapon categories unfold under the Weapons entry (default open). */
  weaponsOpen: boolean;
};

export const SIDEBAR_WIDTH_KEY = "wf_sidebar_width";
export const SIDEBAR_COLLAPSED_KEY = "wf_sidebar_collapsed";
export const SIDEBAR_ORDER_KEY = "wf_sidebar_order";
export const SIDEBAR_WEAPONS_OPEN_KEY = "wf_sidebar_weapons_open";

export const MIN_WIDTH = 180;
export const MAX_WIDTH = 420;
export const DEFAULT_WIDTH = 300;

export function clampWidth(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_WIDTH;
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(value)));
}

/** Merge stored order with the canonical list (new views appended, removed dropped). */
export function mergeSidebarOrder(stored: unknown): ViewName[] {
  const valid = Array.isArray(stored)
    ? stored.filter((v): v is ViewName => (VIEW_NAMES as readonly string[]).includes(v))
    : [];
  const missing = VIEW_NAMES.filter((v) => !valid.includes(v));
  return [...valid, ...missing];
}

export function loadSidebarState(): SidebarState {
  return {
    width: clampWidth(readStoredJson<number>(SIDEBAR_WIDTH_KEY, DEFAULT_WIDTH)),
    collapsed: readStoredJson<boolean>(SIDEBAR_COLLAPSED_KEY, false),
    order: mergeSidebarOrder(readStoredJson<unknown>(SIDEBAR_ORDER_KEY, [])),
    weaponsOpen: readStoredJson<boolean>(SIDEBAR_WEAPONS_OPEN_KEY, true),
  };
}

export function saveSidebarState(state: SidebarState): void {
  writeStorage(SIDEBAR_WIDTH_KEY, state.width);
  writeStorage(SIDEBAR_COLLAPSED_KEY, state.collapsed);
  writeStorage(SIDEBAR_ORDER_KEY, state.order);
  writeStorage(SIDEBAR_WEAPONS_OPEN_KEY, state.weaponsOpen);
}

export function labelFor(view: ViewName): string {
  return VIEW_LABELS[view];
}
