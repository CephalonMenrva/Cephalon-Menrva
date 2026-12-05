// Reverse part index for the Parts view (P3): every distinct blueprint part
// across the whole checklist joined with the items that consume it — the
// "which weapons need this blueprint?" entry point. Pure data; the view
// handles filtering state and the click-through to item details.

import type { ChecklistEntry, ChecklistPart } from "../../shared/api";

export interface PartRow {
  part: ChecklistPart;
  /** Checklist items whose blueprint includes this part, in checklist order. */
  consumers: ChecklistEntry[];
}

/** Dedupe parts by uniqueName (ownership comes from the inventory, so the
 *  flag is identical wherever a part appears) and sort by part name. */
export function indexParts(entries: ChecklistEntry[]): PartRow[] {
  const byUnique = new Map<string, PartRow>();
  for (const e of entries) {
    for (const p of e.parts) {
      const row = byUnique.get(p.uniqueName);
      if (row) {
        row.consumers.push(e);
      } else {
        byUnique.set(p.uniqueName, { part: p, consumers: [e] });
      }
    }
  }
  const rows = [...byUnique.values()];
  rows.sort((a, b) => a.part.name.localeCompare(b.part.name));
  return rows;
}

/** Search matches the part name OR any consuming item's name, so typing a
 *  weapon/warframe name surfaces the blueprints to hunt for it. */
export function filterPartRows(rows: PartRow[], query: string, missingOnly: boolean): PartRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    if (missingOnly && r.part.owned) return false;
    if (q === "") return true;
    return (
      r.part.name.toLowerCase().includes(q) ||
      r.consumers.some((c) => c.name.toLowerCase().includes(q))
    );
  });
}
