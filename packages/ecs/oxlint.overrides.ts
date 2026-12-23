// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

export default [
  restrictImports({
    files: ["packages/ecs/src/**"],
    group: [
      "three",
      "three/*",
      "@jolly-pixel/backend.three",
      "@jolly-pixel/backend.three/*",
      "@jolly-pixel/runtime",
      "@jolly-pixel/runtime/*"
    ],
    message: "The ECS stays renderer-agnostic."
  })
];
