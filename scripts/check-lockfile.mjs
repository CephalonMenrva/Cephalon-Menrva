#!/usr/bin/env node
// Lockfile guard, wired up as the pre-commit hook (.githooks/pre-commit,
// enabled per clone with `npm run hooks:install`).
//
// Rule: whatever this commit carries, its package-lock.json must match its
// package.json. CI installs with `npm ci`, which fails outright when the two
// drift apart — this already bit the repo once (see .npmrc). So dependency
// changes to package.json require an updated lockfile in the same commit,
// and a lockfile change that package.json doesn't back is rejected too.
// Non-dependency edits to package.json (scripts, version, …) pass without
// touching the lockfile.
//
// Everything is checked against the staged snapshot (`git show :<path>`),
// never the working tree, and needs no network access.

import { execFileSync } from "node:child_process";

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });

const root = git("rev-parse", "--show-toplevel").trim();
const gitTop = (...args) => git("-C", root, ...args);
const readBlob = (ref) => JSON.parse(gitTop("show", ref));

const DEP_FIELDS = ["dependencies", "devDependencies", "optionalDependencies"];

// Key-order-insensitive comparison of two {name: range} records.
const sameRecord = (a, b) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

const staged = gitTop("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z")
  .split("\0")
  .filter(Boolean);
const pkgStaged = staged.includes("package.json");
const lockStaged = staged.includes("package-lock.json");

if (!pkgStaged && !lockStaged) {
  console.log("check-lockfile: OK");
  process.exit(0);
}

// The package.json this commit carries, and whether its dependency fields
// differ from HEAD's.
let oldPkg = {};
try {
  oldPkg = readBlob("HEAD:package.json");
} catch {
  oldPkg = {}; // no HEAD version yet (first commit) — treat everything as new
}
const newPkg = pkgStaged ? readBlob(":package.json") : oldPkg;

const depsChanged =
  pkgStaged && DEP_FIELDS.some((f) => !sameRecord(newPkg[f] ?? {}, oldPkg[f] ?? {}));

if (!lockStaged && !depsChanged) {
  // package.json changed outside its dependency fields — no lockfile update
  // needed, and none is staged.
  console.log("check-lockfile: OK");
  process.exit(0);
}

// From here on, the lockfile this commit carries must match newPkg: prefer
// the staged one, fall back to HEAD's when it isn't part of the commit.
let lock;
try {
  lock = readBlob(lockStaged ? ":package-lock.json" : "HEAD:package-lock.json");
} catch {
  console.error(
    "check-lockfile: package-lock.json is missing from this commit.\n" +
      "Fix: run `npm install`, then `git add package-lock.json`.",
  );
  process.exit(1);
}

const rootPkg = lock.packages?.[""];
if (!rootPkg) {
  console.error(
    'check-lockfile: package-lock.json has no packages[""] entry — unexpected lockfile format.',
  );
  process.exit(1);
}

const diffs = [];
for (const field of DEP_FIELDS) {
  const want = newPkg[field] ?? {};
  const have = rootPkg[field] ?? {};
  const keys = [...new Set([...Object.keys(want), ...Object.keys(have)])].sort();
  for (const k of keys) {
    if (want[k] !== have[k]) {
      diffs.push(
        `  ${field}["${k}"]: lockfile "${have[k] ?? "missing"}" vs package.json "${want[k] ?? "missing"}"`,
      );
    }
  }
}

if (diffs.length) {
  const fix = !lockStaged
    ? "Fix: run `npm install`, then `git add package-lock.json` (it is not part of this commit)."
    : !pkgStaged
      ? "Fix: package.json is not part of this commit — include the matching package.json change, or restore package-lock.json."
      : "Fix: run `npm install`, then `git add package.json package-lock.json`.";
  console.error(
    "check-lockfile: package-lock.json does not match package.json:\n" +
      diffs.join("\n") +
      "\n" +
      fix,
  );
  process.exit(1);
}

console.log("check-lockfile: OK");
