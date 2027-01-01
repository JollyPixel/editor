// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

export default [
  restrictImports({
    files: ["packages/server/src/**"],
    group: ["node:*", "@jolly-pixel/*/node", "**/node/**", "**/testing/**"],
    message: "The server root entry is browser-safe: Node.js code lives in a node/ folder."
  }),
  restrictImports({
    files: [
      "packages/server/src/{node,testing}.ts",
      "packages/server/src/testing/**",
      "packages/server/src/*/node/**"
    ],
    group: ["fastify", "@fastify/*"],
    message: "Only a concern's node/routes.ts, src/http/node/ and ServerApi speak Fastify."
  }),
  {
    files: ["packages/server/src/**"],
    rules: {
      "no-console": "error" as const
    }
  },
  {
    files: [
      "packages/server/src/*/node/routes.ts",
      "packages/server/src/http/node/**",
      "packages/server/src/server/node/ServerApi.ts"
    ],
    rules: {
      "no-restricted-imports": "off" as const
    }
  }
];
