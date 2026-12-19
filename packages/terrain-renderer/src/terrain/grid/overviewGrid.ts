// Import Internal Dependencies
import { CHUNK_SAMPLES } from "./ChunkCoord.ts";
import type { TileCoord } from "./TileCoord.ts";

// CONSTANTS
export const OVERVIEW_SPACING = 16;
export const OVERVIEW_SAMPLES = CHUNK_SAMPLES / OVERVIEW_SPACING;
export const OVERVIEW_SAMPLE_COUNT = OVERVIEW_SAMPLES * OVERVIEW_SAMPLES;

export function isOverviewTile(
  tile: TileCoord
): boolean {
  const { x, z } = tile.localGrid;
  const spacing = OVERVIEW_SPACING * tile.tier;

  return x % spacing === 0 && z % spacing === 0;
}
