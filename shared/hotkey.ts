// Overlay toggle hotkey: parse/validate/format Electron accelerator strings
// (2026-12-25). Pure and Electron-free so main (registration + settings
// sanitizing), the renderer (the Settings recorder) and the tests all share
// one grammar. 100% coverage mandate.

/**
 * 2026-12-25: default changed from Ctrl+Shift+Space — that combo collides
 * with Warframe's own keybinds, so fresh installs (and every stored settings
 * file without a choice yet) get Ctrl+Alt+Space instead.
 */
export const DEFAULT_OVERLAY_HOTKEY = "CommandOrControl+Alt+Space";

/** Modifier tokens in canonical order (formatting + display). */
export const HOTKEY_MODIFIER_ORDER = ["CommandOrControl", "Alt", "Shift", "Super"] as const;

export type HotkeyModifier = (typeof HOTKEY_MODIFIER_ORDER)[number];

const MODIFIER_SET = new Set<string>(HOTKEY_MODIFIER_ORDER);

/** Single letters/digits (any case; letters normalize to lowercase). */
const PLAIN_KEY = /^[a-zA-Z0-9]$/;
const FUNCTION_KEY = /^F([1-9]|1[0-2])$/;
const NAMED_KEYS = new Set([
  "Space",
  "Enter",
  "Up",
  "Down",
  "Left",
  "Right",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

export interface ParsedHotkey {
  /** Canonical modifier order, no duplicates. */
  mods: HotkeyModifier[];
  /** One key token (letters lowercase). */
  key: string;
}

/** Outcome of a hotkey set request (Settings recorder -> main). */
export type OverlayHotkeyResult =
  { ok: true; hotkey: string } | { ok: false; reason: "invalid" | "taken" };

export function isModifierToken(token: string): boolean {
  return MODIFIER_SET.has(token);
}

export function isKeyToken(token: string): boolean {
  return PLAIN_KEY.test(token) || FUNCTION_KEY.test(token) || NAMED_KEYS.has(token);
}

/**
 * Parse an accelerator string into its canonical form, or null when it is
 * not a usable global hotkey:
 * - exactly one key token, plus one or more modifier tokens;
 * - at least one of Ctrl/Alt/Win (Shift-only combos fire while typing
 *   everywhere and are rejected on purpose);
 * - no duplicate modifiers, no unknown tokens.
 */
export function parseHotkey(accel: string): ParsedHotkey | null {
  const parts = accel.split("+");
  if (parts.length < 2 || parts.some((p) => p === "")) return null;
  const mods: HotkeyModifier[] = [];
  let key: string | null = null;
  for (const part of parts) {
    if (isModifierToken(part)) {
      if (mods.includes(part as HotkeyModifier)) return null; // duplicate modifier
      mods.push(part as HotkeyModifier);
    } else if (key === null && isKeyToken(part)) {
      key = part.length === 1 ? part.toLowerCase() : part;
    } else {
      return null; // unknown token or a second key
    }
  }
  if (key === null) return null; // modifier-only: not registrable
  if (!mods.some((m) => m === "CommandOrControl" || m === "Alt" || m === "Super")) return null;
  return { mods: HOTKEY_MODIFIER_ORDER.filter((m) => mods.includes(m)), key };
}

/** Join mods + key into the canonical accelerator string. */
export function formatHotkey(mods: readonly HotkeyModifier[], key: string): string {
  const ordered = HOTKEY_MODIFIER_ORDER.filter((m) => mods.includes(m));
  return [...ordered, key].join("+");
}

/** True for strings parseHotkey accepts (non-strings are never valid). */
export function isValidHotkey(input: unknown): input is string {
  return typeof input === "string" && parseHotkey(input) !== null;
}

const MOD_LABELS: Record<HotkeyModifier, string> = {
  CommandOrControl: "Ctrl",
  Alt: "Alt",
  Shift: "Shift",
  Super: "Win",
};

/**
 * Human-readable label for the UI ("Ctrl+Alt+Space"). Unparseable input is
 * shown as-is rather than dropped, so a garbage stored value still reads.
 */
export function describeHotkey(accel: string): string {
  const parsed = parseHotkey(accel);
  if (parsed === null) return accel;
  const key = parsed.key.length === 1 ? parsed.key.toUpperCase() : parsed.key;
  return [...parsed.mods.map((m) => MOD_LABELS[m]), key].join("+");
}
