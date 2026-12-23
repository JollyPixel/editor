// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import {
  OVERVIEW_SAMPLE_COUNT,
  OVERVIEW_SAMPLES,
  OVERVIEW_SPACING
} from "#src/terrain/grid/overviewGrid.ts";
import {
  ChunkTextureStore,
  LOOKUP_SIZE,
  OVERVIEW_TEXTURE_SIZE
} from "#src/view/textures/ChunkTextureStore.ts";

// CONSTANTS
const kSlope = 0.5;

function slopeSamples(
  chunkX: number
): Float32Array {
  const samples = new Float32Array(OVERVIEW_SAMPLE_COUNT);
  for (let row = 0; row < OVERVIEW_SAMPLES; row++) {
    for (let column = 0; column < OVERVIEW_SAMPLES; column++) {
      const gridX = chunkX * OVERVIEW_SAMPLES + column;
      samples[row * OVERVIEW_SAMPLES + column] = gridX * OVERVIEW_SPACING * kSlope;
    }
  }

  return samples;
}

function slopeAt(
  store: ChunkTextureStore,
  gridX: number,
  gridZ: number
): [number, number] {
  const data = store.overview.image.data;
  assert.ok(data instanceof Float32Array);
  const texel = (gridZ * OVERVIEW_TEXTURE_SIZE + gridX) * 4;

  return [data[texel + 2], data[texel + 3]];
}

describe("ChunkTextureStore overview", () => {
  test("each overview point holds the slope across its neighbours, even in the next chunk", () => {
    const terrain = new Terrain();
    terrain.addUnloadedChunk(new ChunkCoord(0, 0), slopeSamples(0));
    const store = new ChunkTextureStore(terrain);
    store.overviewChanged([new ChunkCoord(0, 0)]);
    const edge = OVERVIEW_SAMPLES - 1;

    assert.deepEqual(slopeAt(store, 1, 1), [kSlope, 0]);
    assert.deepEqual(slopeAt(store, edge, 1), [kSlope / 2, 0]);

    terrain.addUnloadedChunk(new ChunkCoord(1, 0), slopeSamples(1));
    store.overviewChanged([new ChunkCoord(1, 0)]);
    assert.deepEqual(slopeAt(store, edge, 1), [kSlope, 0]);
    assert.deepEqual(slopeAt(store, edge + 1, 1), [kSlope, 0]);
  });

  test("once uploaded whole, a chunk change uploads only its chunk row and the rows beside it", () => {
    const terrain = new Terrain();
    terrain.addUnloadedChunk(new ChunkCoord(2, 5), slopeSamples(2));
    terrain.addUnloadedChunk(new ChunkCoord(0, 0), slopeSamples(0));
    const store = new ChunkTextureStore(terrain);
    const { overview } = store;

    store.overviewChanged([new ChunkCoord(2, 5)]);
    assert.equal(overview.layerUpdates.size, 0);

    overview.onUpdate?.(overview);
    store.overviewChanged([new ChunkCoord(2, 5)]);
    assert.deepEqual([...overview.layerUpdates].sort((a, b) => a - b), [4, 5, 6]);

    overview.clearLayerUpdates();
    store.overviewChanged([new ChunkCoord(0, 0)]);
    assert.deepEqual([...overview.layerUpdates].sort((a, b) => a - b), [0, 1, LOOKUP_SIZE - 1]);

    store.clear();
    store.overviewChanged([new ChunkCoord(2, 5)]);
    assert.equal(overview.layerUpdates.size, 0);
  });
});
