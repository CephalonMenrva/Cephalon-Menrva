import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov", "json"],
      // M2+ enforces 100% line+branch on these; M0 seeds the pipeline.
      // Shell/UI: app chrome + libs/config tracked from M1; views get
      // component coverage as they gain behavior (M2-M4), E2E covers App.
      include: ["main/**", "shared/**", "src/app/**", "src/lib/**", "src/config/**"],
      exclude: ["main/scan/platform/**", "main/main.ts", "main/preload.ts"],
      // SPEC §8: core logic stays 100% line+branch; UI chrome 95% floor.
      thresholds: {
        "main/**": { lines: 100, branches: 100, functions: 100, statements: 100 },
        "shared/**": { lines: 100, branches: 100, functions: 100, statements: 100 },
        "src/lib/**": { lines: 100, branches: 100, functions: 100, statements: 100 },
        "src/config/**": { lines: 100, branches: 100, functions: 100, statements: 100 },
        "src/app/**": { lines: 95, branches: 95, functions: 95, statements: 95 },
      },
    },
  },
});
