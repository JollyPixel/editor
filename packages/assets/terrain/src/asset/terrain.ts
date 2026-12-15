// Import Third-party Dependencies
import type { AssetKindDescriptor } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { TERRAIN_ICON } from "./icons.ts";
import { TERRAIN_CAPABILITIES } from "./capabilities.ts";

// CONSTANTS
export const TERRAIN_KIND = "terrain";
export const TERRAIN_COMMAND = "terrain.command";
export const TERRAIN_EXTENSION = ".terrain.json";

export const TERRAIN_ASSET: AssetKindDescriptor = {
  kind: TERRAIN_KIND,
  label: "Terrain",
  extension: TERRAIN_EXTENSION,
  icon: TERRAIN_ICON,
  capabilities: TERRAIN_CAPABILITIES
};
