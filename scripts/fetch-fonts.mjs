#!/usr/bin/env node
// Downloads the latin woff2 subsets for Rajdhani (display) and Barlow (body)
// from Google Fonts into src/assets/fonts/ and emits fonts.css.
// Fonts are OFL-licensed; licenses are saved alongside.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT_DIR = path.resolve(import.meta.dirname, "../src/assets/fonts");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

const FAMILY =
  "family=Barlow:wght@300;400;500;600&family=Rajdhani:wght@400;500;600;700";
const CSS_URL = `https://fonts.googleapis.com/css2?${FAMILY}&display=swap`;

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  const css = await (
    await fetch(CSS_URL, { headers: { "User-Agent": UA } })
  ).text();

  // Keep only latin blocks: each @font-face follows a /* latin */ comment.
  const blocks = css.matchAll(
    /\/\* ([a-z-]+) \*\/\s*@font-face\s*{([^}]+)}/g,
  );

  const outLines = [];
  let count = 0;
  for (const [, subset, body] of blocks) {
    if (subset !== "latin") continue;
    const family = /font-family: '([^']+)'/.exec(body)?.[1];
    const weight = /font-weight: (\d+)/.exec(body)?.[1];
    const style = /font-style: (\w+)/.exec(body)?.[1];
    const url = /url\((https:[^)]+\.woff2)\)/.exec(body)?.[1];
    if (!family || !weight || !url) continue;

    const file = `${family.replace(/\s+/g, "")}-${weight}-${subset}.woff2`;
    const bytes = await (await fetch(url)).arrayBuffer();
    writeFileSync(path.join(OUT_DIR, file), Buffer.from(bytes));

    outLines.push(
      `@font-face {\n  font-family: '${family}';\n  font-style: ${style};\n  font-weight: ${weight};\n  font-display: swap;\n  src: url('./${file}') format('woff2');\n}`,
    );
    count++;
  }

  writeFileSync(path.join(OUT_DIR, "fonts.css"), outLines.join("\n\n") + "\n");

  for (const fam of ["barlow", "rajdhani"]) {
    const lic = await fetch(
      `https://raw.githubusercontent.com/google/fonts/main/ofl/${fam}/OFL.txt`,
    );
    if (lic.ok) writeFileSync(path.join(OUT_DIR, `OFL-${fam}.txt`), await lic.text());
  }

  console.log(`fetch-fonts: wrote ${count} faces to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
