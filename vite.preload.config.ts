// Bundles the Electron preload into ONE self-contained CJS file:
// sandboxed preloads can only require `electron` + node builtins, so the
// shared/ipcChannels import must be inlined at build time.
// Output overwrites the (never-executed) tsc emit at dist/electron/main/preload.js.

import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist/electron/main",
    emptyOutDir: false,
    target: "chrome130",
    lib: {
      entry: "main/preload.ts",
      formats: ["cjs"],
      fileName: () => "preload.js",
    },
    rollupOptions: { external: ["electron"] },
  },
});
