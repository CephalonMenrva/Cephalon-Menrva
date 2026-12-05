// Reverse part index for the Parts view (P3): every distinct blueprint part
// AND crafting material across the whole checklist joined with the items that
// consume them — the "which weapons need this blueprint?" entry point, now
// also "what needs this resource?". Pure data; the view handles filtering
// state and the click-through to item details.

import type { ChecklistEntry, ChecklistPart } from "../../shared/api";

/** "part" = tracked component blueprint; "material" = crafting ingredient
 *  from the recipe join (resources like Orokin Cell, plus weapon part items
 *  like "Acceltra Prime Barrel"). */
export type PartKind = "part" | "material";

/** View filter: one of the two kinds, everything, or the unowned rows. */
export type PartFilter = "all" | "part" | "material" | "missing";

export interface PartRow {
  part: ChecklistPart;
  kind: PartKind;
  /** Checklist items whose blueprint includes this part/material, in
   *  checklist order. */
  consumers: ChecklistEntry[];
}

/** Dedupe rows by uniqueName and sort by name. Parts are indexed before
 *  materials, so a tracked component blueprint keeps its "part" kind; a
 *  material's owned flag comes from the first row seen — the inventory join
 *  is global, so the count is identical on every consumer. */
export function indexParts(entries: ChecklistEntry[]): PartRow[] {
  const byUnique = new Map<string, PartRow>();
  const upsert = (part: ChecklistPart, kind: PartKind, consumer: ChecklistEntry): void => {
    const row = byUnique.get(part.uniqueName);
    if (row) {
      row.consumers.push(consumer);
      return;
    }
    byUnique.set(part.uniqueName, { part, kind, consumers: [consumer] });
  };
  for (const e of entries) {
    for (const p of e.parts) {
      upsert(p, "part", e);
    }
    for (const r of e.craftRequires) {
      // The synthetic own-blueprint tile ("build this item" row) and rows
      // that are already tracked parts of this entry are not materials.
      if (r.uniqueName === e.uniqueName) continue;
      if (e.parts.some((p) => p.uniqueName === r.uniqueName)) continue;
      upsert(
        { uniqueName: r.uniqueName, name: r.name, owned: r.have > 0, icon: r.icon },
        "material",
        e,
      );
    }
  }
  const rows = [...byUnique.values()];
  rows.sort((a, b) => a.part.name.localeCompare(b.part.name));
  return rows;
}

/** Search matches the row name OR any consuming item's name, so typing a
 *  weapon/warframe name surfaces the blueprints/materials to hunt for it. */
export function filterPartRows(rows: PartRow[], query: string, filter: PartFilter): PartRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter === "part" && r.kind !== "part") return false;
    if (filter === "material" && r.kind !== "material") return false;
    if (filter === "missing" && r.part.owned) return false;
    if (q === "") return true;
    return (
      r.part.name.toLowerCase().includes(q) ||
      r.consumers.some((c) => c.name.toLowerCase().includes(q))
    );
  });
}
