// completion-overrides.json handling (SPEC §5): sanitize untrusted disk data,
// toggle pins/exclusions. Pure — the service layer persists the result.

import type { CompletionOverrides } from "./types";

export const EMPTY_OVERRIDES: CompletionOverrides = { pinned: [], excluded: [] };

function strArray(v: unknown): string[] {
  return Array.isArray(v)
    ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length > 0))]
    : [];
}

/** Anything malformed falls back field-wise; never throws on junk data. */
export function sanitizeOverrides(input: unknown): CompletionOverrides {
  if (typeof input !== "object" || input === null || Array.isArray(input))
    return { ...EMPTY_OVERRIDES };
  const o = input as Partial<CompletionOverrides>;
  return { pinned: strArray(o.pinned), excluded: strArray(o.excluded) };
}

function toggle(list: string[], uniqueName: string): string[] {
  return list.includes(uniqueName) ? list.filter((x) => x !== uniqueName) : [...list, uniqueName];
}

export function togglePin(o: CompletionOverrides, uniqueName: string): CompletionOverrides {
  return { ...o, pinned: toggle(o.pinned, uniqueName) };
}

export function toggleExclude(o: CompletionOverrides, uniqueName: string): CompletionOverrides {
  return { ...o, excluded: toggle(o.excluded, uniqueName) };
}
