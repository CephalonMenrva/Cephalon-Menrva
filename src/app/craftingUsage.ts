// Crafting-ingredient warnings (M6.8): join the usage edges from the main
// process with the live checklist stages. A weapon shows the "!" badge only
// while at least one weapon that consumes it is NOT mastered — the warning
// clears itself once those are done. Weapons that are not on the checklist
// (excluded by the user, or not masterable upstream) neither warn nor block:
// edges naming them are dropped here, since nothing can be mastered.

import type { ChecklistEntry, CraftingUsage, Stage } from "../../shared/api";

/** A weapon that consumes the ingredient, with its current stage. */
export interface IngredientConsumer {
  uniqueName: string;
  name: string;
  stage: Stage;
}

/** ingredient uniqueName -> consuming weapons resolved against the checklist. */
export function indexIngredientConsumers(
  usage: CraftingUsage | null,
  entries: ChecklistEntry[],
): Map<string, IngredientConsumer[]> {
  const out = new Map<string, IngredientConsumer[]>();
  if (!usage) return out;
  const byUnique = new Map(entries.map((e) => [e.uniqueName, e]));
  for (const edge of usage.edges) {
    const consumer = byUnique.get(edge.consumer);
    if (!consumer) continue; // untracked consumer: cannot be mastered, never blocks
    if (!byUnique.has(edge.ingredient)) continue; // untracked ingredient: no card, no warning
    const list = out.get(edge.ingredient);
    if (list)
      list.push({ uniqueName: consumer.uniqueName, name: consumer.name, stage: consumer.stage });
    else
      out.set(edge.ingredient, [
        { uniqueName: consumer.uniqueName, name: consumer.name, stage: consumer.stage },
      ]);
  }
  return out;
}
