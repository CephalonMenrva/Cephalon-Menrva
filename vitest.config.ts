import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      // json-summary feeds scripts/coverage-warning.mjs (soft-target warnings).
      reporter: ["text", "html", "lcov", "json", "json-summary"],
      // Shell/UI: app chrome + libs/config tracked from M1; views get
      // component coverage as they gain behavior (M2-M4), E2E covers App.
      include: ["main/**", "shared/**", "src/app/**", "src/lib/**", "src/config/**"],
      exclude: ["main/scan/platform/**", "main/main.ts", "main/preload.ts"],
      // Policy (2026-12-14): 92% is the hard floor that fails CI (SPEC §8's
      // original 100% ideal). Shortfalls above the floor are warnings, not
      // build breakers — scripts/coverage-warning.mjs emits them (GitHub
      // ::warning:: annotations in Actions) so near-misses stay visible.
      thresholds: {
        "main/**": { lines: 92, branches: 92, functions: 92, statements: 92 },
        "shared/**": { lines: 92, branches: 92, functions: 92, statements: 92 },
        "src/lib/**": { lines: 92, branches: 92, functions: 92, statements: 92 },
        "src/config/**": { lines: 92, branches: 92, functions: 92, statements: 92 },
        "src/app/**": { lines: 92, branches: 92, functions: 92, statements: 92 },
      },
    },
  },
});
