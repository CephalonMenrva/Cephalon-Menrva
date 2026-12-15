// db:report — M2 acceptance check. Merges the item DB with live drop data
// and prints best-farm rows + join statistics so the pipeline can be eyeballed:
//   npm run db:report

import { mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  bestFarmSources,
  flattenDropData,
  indexDropRows,
  normalizeItemKey,
  resolveKey,
  type DropRow,
} from "../main/data/dropData";
import { loadDropData } from "../main/data/dropFetch";
import { buildRelicTables } from "../main/data/relicData";
import { buildItemDb } from "./item-db-source";

function fmt(r: DropRow): string {
  const bits: string[] = [r.source];
  if (r.relicTier) bits.push(r.relicTier);
  if (r.rotation) bits.push(`rot ${r.rotation}`);
  if (r.chance != null) bits.push(`${r.chance}%`);
  return `${r.place} (${bits.join(", ")})`;
}

async function main(): Promise<void> {
  const db = buildItemDb();
  const cachePath = path.join(process.cwd(), ".cache", "drop-data-cache.json");
  const { data, fromCache } = await loadDropData({
    cachePath,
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

  const dropRows = flattenDropData(data);
  const index = indexDropRows(dropRows);

  // Join statistics across the whole DB (items + their parts).
  let total = 0;
  let matched = 0;
  for (const e of db.entries) {
    total++;
    if (index.has(normalizeItemKey(e.name))) matched++;
    for (const part of e.parts) {
      total++;
      if (index.has(resolveKey(part.name))) matched++;
    }
  }
  console.log(
    `drop data ${fromCache ? "from cache" : "fetched"}: ${db.entries.length} items, ` +
      `${total} checklist names, ${matched} matched in drops (${((matched / total) * 100).toFixed(1)}%)`,
  );

  const demo = [
    "Ash",
    "Ash Prime",
    "Ash Prime Chassis",
    "Ash Prime Neuroptics",
    "Ash Prime Systems",
    "Furis",
    "Dex Furis",
    "Marelok",
    "Soma Prime Receiver",
  ];
  console.log("\nbest farm sources:");
  for (const name of demo) {
    const rows = bestFarmSources(index, name);
    console.log(
      `  ${name.padEnd(24)} → ${rows.length ? rows.map(fmt).join("  |  ") : "(no drop data)"}`,
    );
  }

  // Relic sanity (M6.1d, docs/relicOddsPlan.md): every per-state chance sum
  // should sit at ~100 for the states a table carries — deviations point at
  // upstream data gaps (Meso D1's Intact sums to 74.66: one common row is
  // missing upstream). Tables missing a state are listed too; Requiem ETERNA
  // is legitimately Intact-only. The odds math normalizes sums itself, so
  // these lines are upstream-report material, not app breakage.
  const relicTables = buildRelicTables({}, dropRows);
  const sumGaps: string[] = [];
  const missingStates: string[] = [];
  for (const t of relicTables) {
    for (const s of ["Exceptional", "Intact", "Flawless", "Radiant"] as const) {
      if (!t.rewards.some((r) => r.chances[s] !== undefined)) {
        missingStates.push(`${t.id}: no ${s} rows`);
        continue;
      }
      const sum = t.rewards.reduce((acc, r) => acc + (r.chances[s] ?? 0), 0);
      if (Math.abs(sum - 100) > 1) sumGaps.push(`${t.id} ${s}: sums to ${sum.toFixed(2)}%`);
    }
  }
  console.log(`\nrelic sanity (${relicTables.length} tables):`);
  if (sumGaps.length === 0) console.log("  every per-state chance sum within 1% of 100");
  else for (const g of sumGaps) console.log(`  sum off 100%: ${g}`);
  if (missingStates.length === 0) console.log("  every table carries all four states");
  else for (const m of missingStates) console.log(`  missing state: ${m}`);
}

main().catch((err) => {
  console.error("db:report failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
