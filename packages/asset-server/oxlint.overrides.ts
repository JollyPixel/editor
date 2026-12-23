// Import Internal Dependencies
import { restrictImports } from "../../scripts/oxlint/restrictImports.ts";

// CONSTANTS
const kLayers = ["common", "model", "storage", "catalog", "live", "client", "node"];

export default kLayers.slice(0, -1).map((layer, index) => restrictImports({
  files: [`packages/asset-server/src/${layer}/**`],
  group: kLayers.slice(index + 1).map((upper) => `**/${upper}/**`),
  message: `asset-server layers import downward only: ${kLayers.join(" <- ")}.`
}));
