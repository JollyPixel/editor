// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { resampleHeights } from "#src/terrain/chunk/resample.ts";
import { ChunkGrid } from "#src/terrain/grid/ChunkGrid.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { chunkOverview } from "#src/terrain/OverviewMap.ts";
import { surfaceHeight } from "#src/terrain/surface/surfaceHeight.ts";
import {
  TILE_SAMPLE_COUNT,
  TileCoord
} from "#src/terrain/grid/TileCoord.ts";

// CONSTANTS
const kChunk = new ChunkCoord(0, 0);
const kTolerance = 1e-4;

function bumpyTerrain(): Terrain {
  const heights = new Float32Array(CHUNK_SAMPLE_COUNT);
  for (let localZ = 0; localZ < CHUNK_SAMPLES; localZ++) {
    for (let localX = 0; localX < CHUNK_SAMPLES; localX++) {
      heights[localZ * CHUNK_SAMPLES + localX] = 9 * Math.sin(localX * 1.7) * Math.cos(localZ * 1.3);
    }
  }
  const terrain = new Terrain();
  terrain.addChunk(kChunk, { heights });

  return terrain;
}

describe("resampleHeights", () => {
  test("refining x2 to x4 keeps the surface along an edge shared with a x2 neighbour", () => {
    const terrain = new Terrain();
    terrain.addChunk(kChunk, { heights: new Float32Array(ChunkGrid.at(2).sampleCount) });
    const neighbour = new Float32Array(ChunkGrid.at(2).sampleCount);
    neighbour[ChunkGrid.at(2).resolution] = 8;
    terrain.addChunk(new ChunkCoord(1, 0), { heights: neighbour });
    const expected = surfaceHeight(terrain, 63.75, 0.5);

    const heights = resampleHeights(terrain, kChunk, 4);

    assert.equal(expected, 4);
    assert.equal(heights[3 * ChunkGrid.at(4).resolution - 1], expected);
  });

  test("refining keeps the drawn surface in place, at x2 and x4", () => {
    const terrain = bumpyTerrain();
    for (const tier of [2, 4] as const) {
      const heights = resampleHeights(terrain, kChunk, tier);
      const resolution = CHUNK_SAMPLES * tier;
      for (let gridZ = 0; gridZ < resolution - tier; gridZ++) {
        for (let gridX = 0; gridX < resolution - tier; gridX++) {
          const expected = surfaceHeight(terrain, gridX / tier, gridZ / tier);
          assert.ok(expected !== null);
          assert.ok(
            Math.abs(heights[gridZ * resolution + gridX] - expected) < kTolerance,
            `x${tier} sample ${gridX},${gridZ}`
          );
        }
      }
    }
  });

  test("coarsening a refined chunk gives back its original heights exactly", () => {
    const terrain = bumpyTerrain();
    const chunk = terrain.chunk(kChunk);
    assert.ok(chunk);
    const original = chunk.copyHeights();
    terrain.changeTier(kChunk, resampleHeights(terrain, kChunk, 4));

    assert.deepEqual(resampleHeights(terrain, kChunk, 1), original);
  });
});

describe("Terrain tiers", () => {
  test("a tile written at x2 recomputes the chunk's overview, and refuses a x1 tile", () => {
    const terrain = bumpyTerrain();
    terrain.changeTier(kChunk, resampleHeights(terrain, kChunk, 2));
    const heights = new Float32Array(TILE_SAMPLE_COUNT).fill(7);
    terrain.writeTile(new TileCoord(kChunk, 4, 4, 2), heights);

    const chunk = terrain.chunk(kChunk);
    assert.ok(chunk);
    assert.deepEqual(terrain.overview.samples(kChunk), chunkOverview(chunk).samples);
    assert.equal(terrain.sampleAt(32, 32), 7);
    assert.throws(() => terrain.writeTile(new TileCoord(kChunk, 1, 1), heights), /x1, its chunk at x2/);
  });
});
