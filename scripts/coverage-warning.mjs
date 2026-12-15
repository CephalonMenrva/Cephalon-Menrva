#!/usr/bin/env node
// Soft coverage warnings (policy 2026-12-14): the vitest thresholds in
// vitest.config.ts hard-fail CI below 92%; falling short of the original
// 100% target (SPEC §8) above that floor is a *warning*, not a build
// breaker. Reads coverage/coverage-summary.json (json-summary reporter) and
// emits GitHub Actions ::warning:: annotations when running in Actions,
// plain WARN lines otherwise. Always exits 0 — vitest owns the hard failure.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const SUMMARY = path.join(ROOT, "coverage", "coverage-summary.json");
const TARGET = 100;
const FLOOR = 92;

if (!existsSync(SUMMARY)) {
  console.warn(
    `coverage-warning: ${path.relative(ROOT, SUMMARY)} not found — run tests with --coverage first; skipping.`,
  );
  process.exit(0);
}

const { total } = JSON.parse(readFileSync(SUMMARY, "utf8"));
const metrics = ["lines", "statements", "functions", "branches"].filter(
  (m) => typeof total?.[m]?.pct === "number" && total[m].pct < TARGET,
);

if (metrics.length === 0) {
  console.log(`coverage-warning: all metrics at ${TARGET}% — nothing to report.`);
  process.exit(0);
}

const isActions = process.env.GITHUB_ACTIONS === "true";
for (const m of metrics) {
  const pct = total[m].pct;
  const message = `${m} coverage ${pct}% is below the ${TARGET}% target (hard floor: ${FLOOR}%)`;
  if (isActions) console.log(`::warning title=Coverage below target::${message}`);
  else console.warn(`WARN  ${message}`);
}
