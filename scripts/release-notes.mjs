#!/usr/bin/env node
// release-notes.mjs — turns the current version's CHANGELOG section into
// release-notes.md, which electron-builder publishes verbatim as the GitHub
// Release body (its documented project-root fallback: see
// app-builder-lib's resolveReleaseBody in out/publish/PublishManager.js).
// The release job runs this right before `electron-builder --publish`;
// the file is generated, so it's gitignored.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { version } = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const changelog = await readFile(path.join(root, "CHANGELOG.md"), "utf8");

const heading = `## [${version}]`;
const lines = changelog.split(/\r?\n/);
const start = lines.findIndex((line) => line.startsWith(heading));
if (start === -1) {
  console.error(`release-notes: CHANGELOG.md has no "${heading}" section`);
  process.exit(1);
}
let end = lines.length;
for (let i = start + 1; i < lines.length; i++) {
  if (lines[i].startsWith("## [")) {
    end = i;
    break;
  }
}

// the Release title already carries the version, so drop the heading line
// itself; trailing blank lines go too
const section = lines.slice(start + 1, end);
while (section.length > 0 && section.at(-1).trim() === "") section.pop();
const body = section.join("\n").trim();
if (body === "") {
  console.error(`release-notes: the "${heading}" section is empty`);
  process.exit(1);
}

await writeFile(path.join(root, "release-notes.md"), `${body}\n`, "utf8");
console.log(`release-notes.md: ${body.length} chars for v${version}`);
