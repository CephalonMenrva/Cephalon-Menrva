// Playwright E2E: drives the real Electron app (no browser download needed -
// _electron uses the app's own binary). Run with `npm run test:e2e`.

import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  reporter: [["list"]],
  projects: [{ name: "electron", testMatch: /\.e2e\.spec\.ts$/ }],
});
