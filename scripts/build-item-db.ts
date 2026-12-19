// db:build — generate resources/item-db.json from the pinned data packages,
// plus resources/drop-rows.json (flattened drop.warframestat.us rows for the
// offline Farm board). Run after bumping warframe-public-export-plus/@wfcd/items.

import { mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { flattenDropData } from "../main/data/dropData";
import { loadDropData } from "../main/data/dropFetch";
import { buildCraftingUsage } from "./crafting-usage-source";
import { buildIconHashes, collectIconSlugs } from "./icon-hashes-source";
import { buildItemDb, buildRelicDb } from "./item-db-source";
import { applyWikiIcons } from "./wiki-icons-source";

async function main(): Promise<void> {
  const db = buildItemDb();
  // Bake wiki.warframe.com page images into the slots DE's manifests don't
  // carry yet (Update 45 batch); nulls survive a wiki outage by design.
  const pepIcons = db.entries.filter((e) => e.icon !== null).length;
  const wikiBaked = await applyWikiIcons(db, {
    fetchImpl: (url) => fetch(url),
    log: console.log,
  });
  const counts: Record<string, number> = {};
  for (const e of db.entries) counts[e.category] = (counts[e.category] ?? 0) + 1;
  const primes = db.entries.filter((e) => e.isPrime).length;
  const multiPart = db.entries.filter((e) => e.parts.length > 0).length;

  mkdirSync(path.join(process.cwd(), "resources"), { recursive: true });
  const out = path.join(process.cwd(), "resources", "item-db.json");
  writeFile(out, JSON.stringify(db));

  const { data, fromCache } = await loadDropData({
    cachePath: path.join(process.cwd(), ".cache", "drop-data-cache.json"),
    fetchImpl: (url) => fetch(url),
    readFile: async (p) => {
      try {
        return await readFile(p, "utf8");
      } catch {
        return null;
      }
    },
    writeFile: async (p, content) => {
      mkdirSync(path.dirname(p), { recursive: true });
      await writeFile(p, content);
    },
  });
  const rows = flattenDropData(data);
  await writeFile(path.join(process.cwd(), "resources", "drop-rows.json"), JSON.stringify(rows));

  const relicDb = buildRelicDb(rows);
  await writeFile(path.join(process.cwd(), "resources", "relics.json"), JSON.stringify(relicDb));

  const iconHashes = buildIconHashes(collectIconSlugs(db, relicDb));
  await writeFile(
    path.join(process.cwd(), "resources", "icon-hashes.json"),
    JSON.stringify(iconHashes),
  );

  const usage = buildCraftingUsage();
  await writeFile(
    path.join(process.cwd(), "resources", "crafting-usage.json"),
    JSON.stringify(usage),
  );

  console.log(
    `item-db.json: ${db.entries.length} entries ` +
      `(${Object.entries(counts)
        .map(([k, v]) => `${k}=${v}`)
        .join(", ")}, ` +
      `${primes} prime, ${multiPart} multi-part) from ` +
      `PEP ${db.sources.pep} + @wfcd/items ${db.sources.wfcdItems}; ` +
      `${pepIcons}/${db.entries.length} entry icons from PEP, ` +
      `${wikiBaked} null-icon entries baked from the wiki`,
  );
  console.log(`drop-rows.json: ${rows.length} rows (${fromCache ? "cached" : "fetched"})`);
  console.log(`crafting-usage.json: ${usage.edges.length} ingredient edges (${usage.source})`);
  const withVariants = relicDb.tables.filter((t) => t.variants.length > 0).length;
  console.log(
    `relics.json: ${relicDb.tables.length} relic tables (${withVariants} with inventory variants)`,
  );
  console.log(`icon-hashes.json: ${Object.keys(iconHashes).length} DE content hashes`);
}

main().catch((err) => {
  console.error("db:build failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
