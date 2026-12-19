// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import {
  SPLAT_TEXEL_COUNT,
  SPLAT_TEXELS,
  SPLAT_TILE_TEXEL_COUNT
} from "#src/terrain/chunk/SplatMap.ts";
import {
  SPLAT_CHANNELS,
  SplatTexels
} from "#src/terrain/chunk/SplatTexels.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import {
  OVERVIEW_SAMPLE_COUNT,
  OVERVIEW_SAMPLES
} from "#src/terrain/grid/overviewGrid.ts";
import { TileCoord } from "#src/terrain/grid/TileCoord.ts";
import {
  ChunkTextureStore,
  OVERVIEW_TEXTURE_SIZE,
  SPLAT_WEIGHT_ROW
} from "#src/view/textures/ChunkTextureStore.ts";

function splatLayer(
  store: ChunkTextureStore,
  coord: ChunkCoord
): { indices: Uint8Array; weights: Uint8Array; } {
  const size = SPLAT_TEXEL_COUNT * SPLAT_CHANNELS;
  const weightOffset = SPLAT_WEIGHT_ROW * SPLAT_TEXELS * SPLAT_CHANNELS;
  const layer = store.layer(coord);
  assert.ok(layer !== undefined);
  const offset = layer * store.splat.image.width * store.splat.image.height * SPLAT_CHANNELS;
  const data = store.splat.image.data;
  assert.ok(data instanceof Uint8Array);

  return {
    indices: data.subarray(offset, offset + size),
    weights: data.subarray(offset + weightOffset, offset + weightOffset + size)
  };
}

function overviewSlot(
  store: ChunkTextureStore,
  gridX: number,
  gridZ: number
): number {
  const data = store.overview.image.data;
  assert.ok(data instanceof Float32Array);

  return data[(gridZ * OVERVIEW_TEXTURE_SIZE + gridX) * 4 + 1];
}

describe("ChunkTextureStore splat", () => {
  test("a chunk's splat fills its own layer, and a painted tile re-uploads it", () => {
    const terrain = new Terrain();
    const store = new ChunkTextureStore(terrain);
    const coord = new ChunkCoord(0, 0);
    terrain.addChunk(coord, { splat: SplatTexels.uniform(SPLAT_TEXEL_COUNT, 2) });
    store.chunkAdded(coord);
    assert.equal(splatLayer(store, coord).indices[0], 2);

    store.splat.clearLayerUpdates();
    const tile = TileCoord.fromIndex(coord, 0);
    terrain.writeSplatTile(tile, SplatTexels.uniform(SPLAT_TILE_TEXEL_COUNT, 7));
    store.splatChanged([tile]);

    const { indices, weights } = splatLayer(store, coord);
    assert.deepEqual([indices[0], weights[0], indices[40 * SPLAT_CHANNELS]], [7, 255, 2]);
    assert.deepEqual([...store.splat.layerUpdates], [store.layer(coord)]);
    assert.equal(overviewSlot(store, 0, 0), 7);
  });

  test("an unloaded chunk shows its overview materials, and leaving clears them", () => {
    const terrain = new Terrain();
    const store = new ChunkTextureStore(terrain);
    const coord = new ChunkCoord(1, 0);
    const materials = new Uint8Array(OVERVIEW_SAMPLE_COUNT).map((_, index) => index + 3);
    terrain.addUnloadedChunk(coord, new Float32Array(OVERVIEW_SAMPLE_COUNT), materials);
    store.overviewChanged([coord]);

    const first = OVERVIEW_SAMPLES;
    const points = [[first, 0], [first + 1, 0], [first, 1], [first + 1, 1]];
    assert.deepEqual(
      points.map(([x, z]) => overviewSlot(store, x, z)),
      [3, 4, 3 + OVERVIEW_SAMPLES, 4 + OVERVIEW_SAMPLES]
    );

    terrain.removeChunk(coord);
    store.overviewChanged([coord]);
    assert.equal(overviewSlot(store, first, 0), 0);
  });
});
