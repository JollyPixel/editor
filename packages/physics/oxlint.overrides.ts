// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

export default [
  restrictImports({
    files: ["packages/physics/src/ecs/**"],
    group: ["three", "three/*", "@jolly-pixel/backend.three", "**/three/**"],
    message: "The physics ECS components stay renderer-agnostic: import " +
      "@jolly-pixel/ecs, three.js code lives in src/three/."
  })
];
