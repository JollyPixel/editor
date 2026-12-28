// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

export default [
  restrictImports({
    files: ["packages/game/src/**"],
    group: ["node:*", "@jolly-pixel/*/node", "**/node/**", "**/player/**"],
    message: "The game root entry is browser-safe and renders nothing: " +
      "Node.js code lives in src/node/, the player in src/player/."
  }),
  restrictImports({
    files: ["packages/game/src/player/**"],
    group: ["node:*", "@jolly-pixel/*/node", "**/node/**"],
    message: "The player runs in the browser: Node.js code lives in src/node/."
  }),
  {
    files: [
      "packages/game/src/node.ts",
      "packages/game/src/node/**"
    ],
    rules: {
      "no-restricted-imports": "off" as const
    }
  }
];
