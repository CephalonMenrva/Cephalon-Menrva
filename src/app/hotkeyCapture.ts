// Pure capture mapping for the Settings hotkey recorder (2026-12-25):
// KeyboardEvent -> canonical Electron accelerator string, or null when the
// key press can't be part of a combo (modifier-only, unsupported key).
// No DOM types in the signature — tests pass plain objects.

import { formatHotkey, type HotkeyModifier } from "../../shared/hotkey";

export interface KeyboardEventLike {
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

/** KeyboardEvent.key -> accelerator token for the non-character keys. */
const NAMED_TOKENS: Record<string, string> = {
  " ": "Space",
  Enter: "Enter",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
};

const FUNCTION_KEY = /^F([1-9]|1[0-2])$/;
const PLAIN_KEY = /^[a-z0-9]$/;

/**
 * Build the accelerator for a keydown, or null when nothing usable was
 * pressed: bare modifiers ("Control" alone) and keys outside the supported
 * set (Tab, ";", Escape — the recorder treats Escape as cancel) map to null.
 * Validity rules (at least one of Ctrl/Alt/Win) stay with isValidHotkey —
 * the caller shows the hint and keeps recording instead of erroring here.
 */
export function buildHotkey(e: KeyboardEventLike): string | null {
  const named = NAMED_TOKENS[e.key];
  const single = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const token =
    named ?? (PLAIN_KEY.test(single) ? single : FUNCTION_KEY.test(e.key) ? e.key : null);
  if (token === null) return null;
  const mods: HotkeyModifier[] = [];
  if (e.ctrlKey) mods.push("CommandOrControl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Super");
  return formatHotkey(mods, token);
}
