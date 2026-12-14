// Import Internal Dependencies
import type { ChunkCoord } from "../grid/ChunkCoord.ts";
import {
  CHUNK_TIERS,
  chunkResolution,
  type ChunkTier
} from "../grid/chunkTier.ts";
import { pointHeight } from "../sampling/pointHeight.ts";
import { quadDiagonal } from "../grid/quadDiagonal.ts";
import type { TerrainReader } from "../Terrain.ts";

type GridHeight = (gridX: number, gridZ: number) => number;

export function resampleHeights(
  terrain: TerrainReader,
  coord: ChunkCoord,
  tier: ChunkTier
): Float32Array {
  const chunk = terrain.chunk(coord);
  if (chunk === undefined) {
    throw new Error(`Chunk ${coord.key} is not loaded.`);
  }

  if (tier <= chunk.tier) {
    const step = chunk.tier / tier;
    const resolution = chunkResolution(tier);
    const heights = new Float32Array(resolution * resolution);
    for (let gridZ = 0; gridZ < resolution; gridZ++) {
      for (let gridX = 0; gridX < resolution; gridX++) {
        heights[gridZ * resolution + gridX] = chunk.sample(gridX * step, gridZ * step);
      }
    }

    return heights;
  }

  const origin = coord.originSample;
  let heights = chunk.copyHeights();
  for (const current of CHUNK_TIERS) {
    if (current < chunk.tier || current >= tier) {
      continue;
    }

    const resolution = chunkResolution(current);
    const source = heights;
    const spacing = 1 / current;
    heights = doubleGrid(resolution, (gridX, gridZ) => (gridX < resolution && gridZ < resolution ?
      source[gridZ * resolution + gridX] :
      pointHeight(terrain, origin.x + gridX * spacing, origin.z + gridZ * spacing)));
  }

  return heights;
}

function doubleGrid(
  resolution: number,
  source: GridHeight
): Float32Array {
  const fine = resolution * 2;
  const heights = new Float32Array(fine * fine);
  for (let fineZ = 0; fineZ < fine; fineZ++) {
    for (let fineX = 0; fineX < fine; fineX++) {
      heights[fineZ * fine + fineX] = midpointHeight(source, fineX, fineZ);
    }
  }

  return heights;
}

function midpointHeight(
  source: GridHeight,
  fineX: number,
  fineZ: number
): number {
  const x = fineX >> 1;
  const z = fineZ >> 1;
  const oddX = (fineX & 1) === 1;
  const oddZ = (fineZ & 1) === 1;
  if (!oddX && !oddZ) {
    return source(x, z);
  }
  if (oddX && !oddZ) {
    return (source(x, z) + source(x + 1, z)) / 2;
  }
  if (!oddX && oddZ) {
    return (source(x, z) + source(x, z + 1)) / 2;
  }

  return quadDiagonal(x, z) === "main" ?
    (source(x, z) + source(x + 1, z + 1)) / 2 :
    (source(x + 1, z) + source(x, z + 1)) / 2;
}
