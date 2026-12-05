// Import Node.js Dependencies
import { fileURLToPath } from "node:url";

// Import Third-party Dependencies
import { defineConfig } from "vite";

export default defineConfig({
  root: "examples",
  resolve: {
    alias: [
      {
        find: /^@jolly-pixel\/backend\.three$/,
        replacement: fileURLToPath(new URL("src/index.ts", import.meta.url))
      }
    ]
  }
});

