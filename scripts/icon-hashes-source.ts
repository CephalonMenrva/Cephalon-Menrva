// db:build helper — builds resources/icon-hashes.json: slug -> DE content
// hash (PEP ExportImages manifest) for every icon the app can request
// (item-db entries, blueprint parts, craft ingredients, relic art). The icon
// cache uses these hashes to fall back to content.warframe.com when the
// browse.wf mirror doesn't carry an icon yet (mirror lags game updates).

import { readFileSync } from "node:fs";
import path from "node:path";
import type { ItemDb } from "../main/data/itemDb/types";
import type { RelicDb } from "../main/data/relicData";

const ROOT = process.cwd();
const PEP_IMAGES = "node_modules/warframe-public-export-plus/ExportImages.json";

/** Every icon slug the renderer can ask the icon protocol for. */
export function collectIconSlugs(db: ItemDb, relicDb: RelicDb): Set<string> {
  const slugs = new Set<string>();
  for (const e of db.entries) {
    if (e.icon) slugs.add(e.icon);
    for (const part of e.parts) if (part.icon) slugs.add(part.icon);
    for (const craft of e.craftRequires) if (craft.icon) slugs.add(craft.icon);
  }
  for (const t of relicDb.tables) {
    for (const v of t.variants) if (v.icon) slugs.add(v.icon);
  }
  return slugs;
}

interface ImageRow {
  contentHash?: string;
}

/**
 * Hash map for the given slugs, sorted for stable diffs. Slugs missing from
 * the manifest (brand-new content PEP hasn't picked up yet) are skipped —
 * they fall back to mirror-only behavior like before.
 */
export function buildIconHashes(slugs: Iterable<string>): Record<string, string> {
  const images = JSON.parse(
    readFileSync(path.join(ROOT, PEP_IMAGES), "utf8"),
  ) as Record<string, ImageRow>;
  const out: Record<string, string> = {};
  const sorted = [...slugs].sort();
  for (const slug of sorted) {
    const hash = images[slug]?.contentHash;
    if (typeof hash === "string" && /^[\w.+-]{4,64}$/.test(hash)) out[slug] = hash;
  }
  return out;
}
