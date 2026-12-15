// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { resampleHeights } from "#src/terrain/chunk/resample.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { TileCoord } from "#src/terrain/grid/TileCoord.ts";
import {
  ChunkTextureStore,
  lookupSlot
} from "#src/view/textures/ChunkTextureStore.ts";
import {
  APRON_MARGIN,
  apronSize
} from "#src/view/textures/heightApron.ts";

// CONSTANTS
const kLast = CHUNK_SAMPLES - 1;

function rampHeights(
  base: number
): Float32Array {
  const heights = new Float32Array(CHUNK_SAMPLE_COUNT);
  for (let localZ = 0; localZ < CHUNK_SAMPLES; localZ++) {
    for (let localX = 0; localX < CHUNK_SAMPLES; localX++) {
      heights[localZ * CHUNK_SAMPLES + localX] = base + localX + localZ * 0.01;
    }
  }

  return heights;
}

describe("ChunkTextureStore tiers", () => {
  test("growing a tier's arrays uploads the layers copied into them, or they stay blank on the GPU", () => {
    const terrain = new Terrain();
    const store = new ChunkTextureStore(terrain);
    for (const x of [0, 2, 4, 6, 8]) {
      const coord = new ChunkCoord(x, 0);
      terrain.addChunk(coord, { heights: rampHeights(x) });
      store.chunkAdded(coord);
      terrain.changeTier(coord, resampleHeights(terrain, coord, 2));
      store.tilesChanged(TileCoord.all(coord));
    }

    const { heights, holes } = store.refinedArrays(2);
    assert.deepEqual([...heights.layerUpdates].sort(), [0, 1, 2, 3, 4]);
    assert.deepEqual([...holes.layerUpdates].sort(), [0, 1, 2, 3, 4]);
  });

  test("a refined chunk moves to its tier's array, grown on demand, and coarsening frees its layer", () => {
    const terrain = new Terrain();
    const replaced: number[] = [];
    const store = new ChunkTextureStore(terrain, { replaced: (tier) => replaced.push(tier) });
    const [coarse, fine, other] = [0, 1, 2].map((x) => {
      const coord = new ChunkCoord(x, 0);
      terrain.addChunk(coord, { heights: rampHeights(x * 100) });
      store.chunkAdded(coord);

      return coord;
    });
    function retier(
      coord: ChunkCoord,
      tier: 1 | 2
    ): void {
      terrain.changeTier(coord, resampleHeights(terrain, coord, tier));
      store.tilesChanged(TileCoord.all(coord));
    }
    function fineTexel(
      gridX: number,
      gridZ: number
    ): number {
      const size = apronSize(2);
      const data = store.refinedArrays(2).heights.image.data;
      assert.ok(data instanceof Float32Array);
      const tierLayer = store.tierLayer(fine);
      assert.ok(tierLayer);
      const layer = tierLayer.layer;

      return data[layer * size * size + (gridZ + APRON_MARGIN) * size + gridX + APRON_MARGIN];
    }
    const placeholder = store.refinedArrays(2).heights;

    retier(fine, 2);
    const slot = lookupSlot(fine) * 4;
    assert.deepEqual(replaced, [2]);
    assert.notEqual(store.refinedArrays(2).heights, placeholder);
    assert.deepEqual(store.tierLayer(fine), { tier: 2, layer: 0 });
    const fineLayer = store.layer(fine);
    assert.ok(fineLayer !== undefined);
    const lookup = store.lookup.image.data;
    assert.ok(lookup instanceof Float32Array);
    assert.deepEqual([...lookup.subarray(slot, slot + 4)], [
      fineLayer + 1, 1, 0, 2
    ]);
    assert.deepEqual([fineTexel(1, 0), fineTexel(-1, 0)], [100.5, (kLast + 100) / 2]);
    const tierLayer = store.tierLayer(coarse);
    assert.ok(tierLayer);
    assert.equal(tierLayer.tier, 1);

    retier(fine, 1);
    retier(other, 2);
    assert.deepEqual(store.tierLayer(fine), { tier: 1, layer: store.layer(fine) });
    assert.deepEqual(store.tierLayer(other), { tier: 2, layer: 0 });
    assert.deepEqual(replaced, [2]);
  });
});
