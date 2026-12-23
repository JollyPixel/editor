// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

export default [
  restrictImports({
    files: ["packages/e2e/src/**"],
    group: ["@jolly-pixel/ui", "@jolly-pixel/ui/*", "@jolly-pixel/editor.*"],
    message: "@jolly-pixel/ui devDepends on e2e: match jolly-* tags and ARIA roles instead."
  })
];
