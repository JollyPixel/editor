// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChunkCoord,
  chunkOverview,
  resampleHeights,
  Terrain,
  TILE_SAMPLE_COUNT,
  TileCoord,
  surfaceHeight
} from "#src/index.ts";
import {
  assertClose,
  chunkAt,
  buildHeights,
  retier,
  buildTerrain
} from "../helpers/terrain.ts";

// CONSTANTS
const kChunk = new ChunkCoord(0, 0);

function bumpyTerrain(): Terrain {
  return buildTerrain([0, 0, (x, z) => 9 * Math.sin(x * 1.7) * Math.cos(z * 1.3)]);
}

describe("resampleHeights", () => {
  test("refining x2 to x4 keeps the surface along an edge shared with a x2 or x1 neighbour", () => {
    for (const [resolution, middle] of [[128, 4], [64, 2]]) {
      const terrain = new Terrain();
      terrain.addChunk(kChunk, { heights: buildHeights((x) => (x === 1 ? 8 : 0), 128) });
      terrain.addChunk(new ChunkCoord(1, 0), {
        heights: buildHeights((x, z) => (x === 0 && z === 1 ? 8 : 0), resolution)
      });

      assert.equal(surfaceHeight(terrain, 63.75, 0.5), middle);
      const heights = resampleHeights(terrain, kChunk, 4);
      assert.deepEqual([heights[1], heights[2], heights[3 * 256 - 1]], [4, 8, middle]);
    }
  });

  test("refining keeps the drawn surface in place, and coarsening gives back the original heights", () => {
    const terrain = bumpyTerrain();
    const original = chunkAt(terrain).copyHeights();
    for (const tier of [2, 4] as const) {
      const resolution = 64 * tier;
      resampleHeights(terrain, kChunk, tier).forEach((height, index) => {
        const x = index % resolution / tier;
        const z = Math.floor(index / resolution) / tier;
        if (x < 63 && z < 63) {
          assertClose(surfaceHeight(terrain, x, z), height, 1e-4, `x${tier} at ${x},${z}`);
        }
      });
    }
    retier(terrain, kChunk, 4);

    assert.deepEqual(resampleHeights(terrain, kChunk, 1), original);
    assert.throws(() => resampleHeights(terrain, new ChunkCoord(1, 0), 2), /1,0 is not loaded/);
  });

  test("a tile written at x2 recomputes the chunk's overview, and refuses a x1 tile", () => {
    const terrain = bumpyTerrain();
    const chunk = retier(terrain, kChunk, 2);
    const heights = new Float32Array(TILE_SAMPLE_COUNT).fill(7);
    terrain.writeTile(new TileCoord(kChunk, 4, 4, 2), heights);

    assert.deepEqual(terrain.overview.samples(kChunk), chunkOverview(chunk).samples);
    assert.equal(terrain.sampleAt(32, 32), 7);
    assert.throws(() => terrain.writeTile(new TileCoord(kChunk, 1, 1), heights), /x1, its chunk at x2/);
  });
});
