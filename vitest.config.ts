import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      // M2+ enforces 100% line+branch on these; M0 seeds the pipeline.
      include: ["main/**", "shared/**"],
      exclude: ["main/scan/**", "main/main.ts", "main/preload.ts"],
    },
  },
});
