// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

export default [
  restrictImports({
    files: ["packages/voxel-renderer/src/document/**"],
    group: ["**/view/**", "three/webgpu", "three/tsl"],
    message: "The voxel document stays headless: it never imports the view."
  })
];
