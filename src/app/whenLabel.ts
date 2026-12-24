// Compact "when" label for the last-updated stamps (featuresToAdd.md #7):
// the status bar's inventory segment and the Bundled-data lines name the
// import/build date instead of hiding it behind a hover. Pure and
// locale-following — tests compare against toLocaleDateString() itself so
// CI locale drift cannot break them.

/** Locale date for an ISO timestamp ("12/2/2026"); null when missing or invalid. */
export function whenLabel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString();
}
