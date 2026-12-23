// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

export default [
  restrictImports({
    files: ["packages/desktop/src/renderer/**"],
    group: ["node:*", "electron"],
    message: "Desktop pages run sandboxed: reach main through the preload API."
  })
];
