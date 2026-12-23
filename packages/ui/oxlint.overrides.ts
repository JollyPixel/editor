// Import Node.js Dependencies
import { readdirSync } from "node:fs";

// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

// CONSTANTS
const kLayers = [
  "core",
  "icon",
  "theme",
  "interaction",
  "feedback",
  "peer",
  "field",
  "tree",
  "network",
  "controls",
  "metrics",
  "containers",
  "facade"
];
export const UI_ELEMENTS = readdirSync(new URL("./src/elements", import.meta.url))
  .map((file: string) => file.replace(/\.ts$/, ""));

export default kLayers.slice(0, -1).map((layer, index) => restrictImports({
  files: [`packages/ui/src/${layer}/**`],
  regex: `^(\\.\\./)+(${kLayers.slice(index + 1).join("|")})/`,
  message: `ui folders import downward only: ${kLayers.join(" <- ")}.`
}));
