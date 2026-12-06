// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import { defineConfig } from "vite";

// Import Internal Dependencies
import { GATE_URL_PATH } from "./src/GateRoutes.ts";

// CONSTANTS
const kRoot = import.meta.dirname;

export default defineConfig({
  root: path.join(kRoot, "src", "client"),
  base: GATE_URL_PATH,
  publicDir: false,
  build: {
    outDir: path.join(kRoot, "dist"),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    modulePreload: {
      polyfill: false
    }
  }
});
