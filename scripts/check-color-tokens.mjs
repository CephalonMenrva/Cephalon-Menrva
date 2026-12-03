#!/usr/bin/env node
// Color-token enforcement (SPEC §3, ported concept from WFHelper's
// scripts/check-color-tokens.mjs): raw color literals and default Tailwind
// palette classes may only appear in allow-listed files.

import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SCAN_DIRS = ["src"];

// Files allowed to contain raw color literals.
const ALLOWED = new Set([path.join("src", "styles", "tokens.css"), path.join("src", "app.css")]);
const ALLOWED_DIRS = ["src/lib/theme", "src/config"].map((d) => d.split("/").join(path.sep));

const PATTERNS = [
  [/#[0-9a-fA-F]{3,8}\b/g, "raw hex color"],
  [/\brgba?\([^)]*\)/g, "rgb()/rgba() literal"],
  [/\bhsla?\([^)]*\)/g, "hsl()/hsla() literal"],
  [/\boklch\([^)]*\)/g, "oklch() literal"],
  [/\btailwindcss:colors\b/g, "raw Tailwind palette reference"],
];

// Default Tailwind palette classes (bg-red-500, text-blue-200, …) bypass tokens.
const PALETTE_CLASS =
  /\b(?:bg|text|border|from|to|via|ring|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(css|tsx?|jsx?)$/.test(entry)) out.push(full);
  }
  return out;
}

const isAllowed = (rel) =>
  ALLOWED.has(rel) || ALLOWED_DIRS.some((d) => rel.startsWith(d + path.sep));

const problems = [];
for (const dir of SCAN_DIRS) {
  for (const file of walk(path.join(ROOT, dir))) {
    const rel = path.relative(ROOT, file);
    if (isAllowed(rel)) continue;
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      for (const [re, label] of PATTERNS) {
        if (re.test(line)) problems.push(`${rel}:${i + 1}: ${label}`);
      }
      const palette = line.match(PALETTE_CLASS);
      if (palette) problems.push(`${rel}:${i + 1}: Tailwind palette class ${palette.join(",")}`);
    });
  }
}

if (problems.length) {
  console.error("Color token violations (use var(--token) / token utilities):");
  for (const p of problems) console.error("  " + p);
  console.error(`Allowed files: ${[...ALLOWED].join(", ")} + ${ALLOWED_DIRS.join(", ")}`);
  process.exit(1);
}
console.log("check-color-tokens: OK");
