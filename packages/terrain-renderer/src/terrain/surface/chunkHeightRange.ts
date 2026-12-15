// Import Internal Dependencies
import { HeightRange } from "../chunk/HeightRange.ts";
import { ChunkCoord } from "../grid/ChunkCoord.ts";
import type { TerrainReader } from "../Terrain.ts";

// CONSTANTS
const kInterpolatedFrom = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1]
] as const;

export function chunkHeightRange(
  terrain: TerrainReader,
  coord: ChunkCoord
): HeightRange | null {
  const chunk = terrain.chunk(coord);
  if (chunk !== undefined) {
    return chunk.heightRange;
  }
  if (!terrain.knows(coord)) {
    return null;
  }

  return HeightRange.union(kInterpolatedFrom.map(
    ([dx, dz]) => terrain.overview.heightRange(new ChunkCoord(coord.x + dx, coord.z + dz))
  ));
}
