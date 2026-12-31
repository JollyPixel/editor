// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  ChunkCoord,
  resampleHeights,
  Terrain,
  type ChunkTier,
  type TerrainChunk
} from "#src/index.ts";

export type HeightAt = number | ((x: number, z: number) => number);
export type ChunkSpec = readonly [x: number, z: number, height?: HeightAt];

export function buildHeights(
  height: HeightAt,
  resolution = CHUNK_SAMPLES
): Float32Array {
  return new Float32Array(resolution ** 2).map((_, index) => (typeof height === "number" ?
    height :
    height(index % resolution, Math.floor(index / resolution))));
}

export function ramp(
  x: number,
  z: number
): number {
  return x + z * 50;
}

export function buildTerrain(
  ...chunks: ChunkSpec[]
): Terrain {
  const terrain = new Terrain();
  for (const [x, z, height] of chunks) {
    terrain.addChunk(new ChunkCoord(x, z), {
      heights: height === undefined ? undefined : buildHeights(height)
    });
  }

  return terrain;
}

export function stripTerrain(
  length: number,
  raised: Readonly<Record<number, HeightAt>> = {}
): Terrain {
  return buildTerrain(...Array.from({ length }, (_, x): ChunkSpec => [x, 0, raised[x] ?? 0]));
}

export function hills(): Terrain {
  return buildTerrain(...[[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]].map(([chunkX, chunkZ]): ChunkSpec => [
    chunkX,
    chunkZ,
    (localX, localZ) => {
      const x = chunkX * CHUNK_SAMPLES + localX;
      const z = chunkZ * CHUNK_SAMPLES + localZ;

      return 6 * Math.sin(x * 0.11) * Math.cos(z * 0.07) + x % 3;
    }
  ]));
}

export function chunkAt(
  terrain: Terrain,
  coord = new ChunkCoord(0, 0)
): TerrainChunk {
  const chunk = terrain.chunk(coord);
  assert.ok(chunk, `chunk ${coord.key} is loaded`);

  return chunk;
}

export function retier(
  terrain: Terrain,
  coord: ChunkCoord,
  tier: ChunkTier
): TerrainChunk {
  return terrain.changeTier(coord, resampleHeights(terrain, coord, tier));
}

export function samplesAround(
  terrain: Terrain,
  { originSample }: ChunkCoord,
  margin = 0
): Float32Array {
  return buildHeights(
    (x, z) => terrain.sampleAt(originSample.x + x - margin, originSample.z + z - margin),
    CHUNK_SAMPLES + margin * 2
  );
}

export function assertClose(
  actual: number | null | undefined,
  expected: number,
  tolerance = 1e-6,
  message = ""
): void {
  assert.ok(
    typeof actual === "number" && Math.abs(actual - expected) <= tolerance,
    `${message} expected ${expected}, got ${actual}`
  );
}
