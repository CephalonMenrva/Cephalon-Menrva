import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      // M2+ enforces 100% line+branch on these; M0 seeds the pipeline.
      // Shell/UI: app chrome + libs/config tracked from M1; views get
      // component coverage as they gain behavior (M2-M4), E2E covers App.
      include: ["main/**", "shared/**", "src/app/**", "src/lib/**", "src/config/**"],
      exclude: ["main/scan/**", "main/main.ts", "main/preload.ts"],
    },
  },
});
