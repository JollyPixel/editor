// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

export default [
  restrictImports({
    files: ["packages/cdp/src/page/**"],
    regex: ".",
    allowTypeImports: true,
    message: "Page functions run in the browser as source text: pass data as the argument."
  })
];
