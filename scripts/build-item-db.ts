// db:build — generate resources/item-db.json from the pinned data packages.
// Run after bumping warframe-public-export-plus / @wfcd/items.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildItemDb } from "./item-db-source";

const db = buildItemDb();
const counts: Record<string, number> = {};
for (const e of db.entries) counts[e.category] = (counts[e.category] ?? 0) + 1;
const primes = db.entries.filter((e) => e.isPrime).length;
const multiPart = db.entries.filter((e) => e.parts.length > 0).length;

mkdirSync(path.join(process.cwd(), "resources"), { recursive: true });
const out = path.join(process.cwd(), "resources", "item-db.json");
writeFileSync(out, JSON.stringify(db));

console.log(
  `item-db.json: ${db.entries.length} entries ` +
    `(${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(", ")}, ` +
    `${primes} prime, ${multiPart} multi-part) from ` +
    `PEP ${db.sources.pep} + @wfcd/items ${db.sources.wfcdItems}`,
);
