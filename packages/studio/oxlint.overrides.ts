// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

export default [
  restrictImports({
    files: [
      "packages/studio/node/**",
      "packages/studio/shared/**",
      "packages/studio/vite/**"
    ],
    group: ["**/src/**"],
    message: "Studio src/ is browser-only: share code through shared/."
  })
];
