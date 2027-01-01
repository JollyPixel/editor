// Import Internal Dependencies
import { ScriptImportPolicy } from "./ScriptImportPolicy.ts";

// CONSTANTS
const kThreeModules = ["three", "three/webgpu", "three/tsl"];

export const SCRIPT_IMPORTS = new ScriptImportPolicy({
  modules: [
    "@jolly-pixel/ecs",
    "@jolly-pixel/backend.three",
    "@jolly-pixel/asset",
    "@jolly-pixel/controls",
    "@jolly-pixel/loop",
    "@jolly-pixel/math",
    "@jolly-pixel/physics",
    "@jolly-pixel/physics/ecs",
    ...kThreeModules
  ],
  relative: true
});

export const SHADER_IMPORTS = new ScriptImportPolicy({
  modules: kThreeModules,
  relative: false
});
