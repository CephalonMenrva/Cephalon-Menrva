// View names + sidebar order (SPEC §6). No router library — the shell
// switches views from a state store, like WFHelper's currentView.

export const VIEW_NAMES = ["dashboard", "warframes", "weapons", "relics", "settings"] as const;

export type ViewName = (typeof VIEW_NAMES)[number];

export const DEFAULT_SIDEBAR_ORDER: ViewName[] = [...VIEW_NAMES];

export const VIEW_LABELS: Record<ViewName, string> = {
  dashboard: "Dashboard",
  warframes: "Warframes",
  weapons: "Weapons",
  relics: "Relics",
  settings: "Settings",
};

// Views that can never be hidden (SPEC §6, WFHelper's rule adapted).
// Reordering in the sidebar is free; a future per-view hide feature must
// refuse to hide these. v1 ships all four, so nothing hides them yet.
export const PINNED_VIEWS: ViewName[] = ["warframes", "settings"];
