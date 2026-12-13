// Import Third-party Dependencies
import type { TerrainChunk } from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { encodeHeightBytes } from "./heights.ts";
import type { TerrainCommand } from "./types.ts";

export type TierChangedCommand = Extract<TerrainCommand, { action: "tier-changed"; }>;

export function currentTier(
  chunk: TerrainChunk
): TierChangedCommand {
  return {
    action: "tier-changed",
    x: chunk.coord.x,
    z: chunk.coord.z,
    tier: chunk.tier,
    heights: encodeHeightBytes(chunk.copyHeights()),
    ...(chunk.holes.empty ? {} : { holes: chunk.holes.copy() })
  };
}
