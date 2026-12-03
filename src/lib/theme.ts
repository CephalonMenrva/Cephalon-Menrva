// Theme runtime (SPEC §3): resolve the stored preset, paint it onto
// :root as CSS custom properties, persist the choice (localStorage, store B).

import { COLOR_TOKENS, DEFAULT_THEME, THEMES, THEME_NAMES, type ThemeName } from "../config/themes";
import { readStoredJson, writeStorage } from "./persistence";

const THEME_KEY = "wf_theme";

/** Stored theme name, or the default when unset/invalid. */
export function getStoredTheme(): ThemeName {
  const stored = readStoredJson<string>(THEME_KEY, DEFAULT_THEME);
  return (THEME_NAMES as readonly string[]).includes(stored)
    ? (stored as ThemeName)
    : DEFAULT_THEME;
}

export function saveTheme(name: ThemeName): void {
  writeStorage(THEME_KEY, name);
}

/** Paint every color token of the preset onto the document root. */
export function applyTheme(name: ThemeName): void {
  const colors = THEMES[name];
  for (const token of COLOR_TOKENS) {
    document.documentElement.style.setProperty(`--${token}`, colors[token]);
  }
  document.documentElement.dataset.theme = name;
}

/** Apply the persisted theme at startup; returns what was applied. */
export function initTheme(): ThemeName {
  const name = getStoredTheme();
  applyTheme(name);
  return name;
}
