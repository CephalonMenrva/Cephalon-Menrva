// Dev tool: regenerate golden fixture slices from the installed data
// packages + a live drops fetch. Run manually when bumping data versions:
//   node scripts/make-fixtures.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const pepFile = (f) =>
  JSON.parse(readFileSync(`node_modules/warframe-public-export-plus/${f}`, "utf8"));
const wfcdFile = (f) =>
  JSON.parse(readFileSync(`node_modules/@wfcd/items/data/json/${f}.json`, "utf8"));
const rows = (x) => (Array.isArray(x) ? x : Object.values(x));
const OUT = "tests/fixtures";

// --- PEP slices -------------------------------------------------------------
const pwf = pepFile("ExportWarframes.json");
const pwn = pepFile("ExportWeapons.json");
const pepWarframes = {};
for (const [k, v] of Object.entries(pwf)) {
  if (k.includes("/Ninja/")) pepWarframes[k] = v; // Ash + AshPrime
}
for (const [k, v] of Object.entries(pwf)) {
  if (v.variantType === "VT_VARIANT") pepWarframes[k] = v; // variant w/o tracked base
}
const pepWeapons = {};
for (const [k, v] of Object.entries(pwn)) {
  if (k.includes("AutoPistol") || k.includes("DexFuris")) pepWeapons[k] = v;
}
console.log(
  "VT_VARIANT warframes:",
  Object.keys(pepWarframes).filter((k) => !k.includes("/Ninja/")),
);
mkdirSync(`${OUT}/pep`, { recursive: true });
writeFileSync(`${OUT}/pep/warframes-slice.json`, JSON.stringify(pepWarframes, null, 1));
writeFileSync(`${OUT}/pep/weapons-slice.json`, JSON.stringify(pepWeapons, null, 1));

// --- @wfcd/items slices ------------------------------------------------------
const pick = (file, match) =>
  rows(wfcdFile(file)).filter((r) => r.uniqueName && match.has(r.uniqueName));
mkdirSync(`${OUT}/wfcd`, { recursive: true });
writeFileSync(
  `${OUT}/wfcd/warframes-slice.json`,
  JSON.stringify(pick("Warframes", new Set(Object.keys(pepWarframes))), null, 1),
);
writeFileSync(
  `${OUT}/wfcd/secondary-slice.json`,
  JSON.stringify(pick("Secondary", new Set(Object.keys(pepWeapons))), null, 1),
);

// --- drops sample ------------------------------------------------------------
const all = await (await fetch("https://drops.warframestat.us/data/all.json")).json();
const [sysKey, nodes] = Object.entries(all.missionRewards)[0];
const nodeName = Object.keys(nodes)[0];
const node = nodes[nodeName];
const trimNode = { ...node };
trimNode.rewards = Object.fromEntries(
  Object.entries(node.rewards).map(([rot, items]) => [rot, items.slice(0, 3)]),
);
const relicHit = all.relics.find(
  (r) => r.tier === "Axi" && r.relicName === "B1" && r.state === "Intact",
);
const sample = {
  missionRewards: { [sysKey]: { [nodeName]: trimNode } },
  relics: [relicHit],
  blueprintLocations: [all.blueprintLocations[0]],
  sortieRewards: all.sortieRewards.slice(0, 1),
  keyRewards: [all.keyRewards[0]],
  deimosRewards: [all.deimosRewards[0]],
  transientRewards: [all.transientRewards[0]],
};
mkdirSync(`${OUT}/drops`, { recursive: true });
writeFileSync(`${OUT}/drops/all-sample.json`, JSON.stringify(sample, null, 1));

console.log("fixtures written under", OUT);
console.log(
  "mission sample:",
  sysKey,
  "/",
  nodeName,
  "| relic:",
  relicHit.relicName,
  "| bp:",
  all.blueprintLocations[0].itemName,
);
