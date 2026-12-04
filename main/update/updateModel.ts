// Auto-update state machine (SPEC §9 M6.4). Pure: electron-updater events
// are normalized to plain data by the service glue and folded into a single
// UpdateStatus for the UI. No Electron imports — 100% unit-tested.

import type { UpdateStatus } from "../../shared/api";

/** Normalized electron-updater events (what the glue forwards). */
export type UpdaterEvent =
  | { type: "checking" }
  | { type: "not-available"; version: string }
  | { type: "available"; version: string; releaseNotes: string | unknown }
  | { type: "download-progress"; percent: number }
  | { type: "update-downloaded"; version: string }
  | { type: "error"; message: string };

/** electron-updater releaseNotes is string | object[] depending on source. */
export function normalizeReleaseNotes(notes: string | unknown): string | null {
  if (typeof notes === "string") return notes;
  if (Array.isArray(notes)) {
    const parts = notes
      .map((n) =>
        typeof n === "object" && n !== null && typeof (n as { note?: unknown }).note === "string"
          ? (n as { note: string }).note
          : null,
      )
      .filter((s): s is string => s !== null);
    return parts.length > 0 ? parts.join("\n") : null;
  }
  return null;
}

export function applyUpdaterEvent(state: UpdateStatus, ev: UpdaterEvent): UpdateStatus {
  switch (ev.type) {
    case "checking":
      return { kind: "checking" };
    case "not-available":
      return { kind: "not-available", current: ev.version };
    case "available":
      return {
        kind: "available",
        version: ev.version,
        releaseNotes: normalizeReleaseNotes(ev.releaseNotes),
      };
    case "download-progress": {
      // Progress only makes sense once a download target exists; percent
      // arrives unclamped from electron-updater, so clamp defensively.
      const version =
        state.kind === "available" || state.kind === "downloading" ? state.version : "";
      if (version === "") return state;
      const percent = Math.max(0, Math.min(100, Math.round(ev.percent)));
      return { kind: "downloading", version, percent };
    }
    case "update-downloaded":
      return { kind: "downloaded", version: ev.version };
    case "error":
      return { kind: "error", message: ev.message };
  }
}
