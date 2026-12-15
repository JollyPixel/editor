// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import { Terrain } from "#src/terrain/Terrain.ts";

function hillHeights(
  coord: ChunkCoord
): Float32Array {
  const heights = new Float32Array(CHUNK_SAMPLE_COUNT);
  const origin = coord.originSample;
  for (let localZ = 0; localZ < CHUNK_SAMPLES; localZ++) {
    for (let localX = 0; localX < CHUNK_SAMPLES; localX++) {
      const x = origin.x + localX;
      const z = origin.z + localZ;
      heights[localZ * CHUNK_SAMPLES + localX] = 6 * Math.sin(x * 0.11) * Math.cos(z * 0.07) + (x % 3);
    }
  }

  return heights;
}

export function hills(): Terrain {
  const terrain = new Terrain();
  for (const [x, z] of [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]]) {
    const coord = new ChunkCoord(x, z);
    terrain.addChunk(coord, { heights: hillHeights(coord) });
  }

  return terrain;
}
