// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { surfaceHeight } from "#src/terrain/surface/surfaceHeight.ts";
import { TILE_SAMPLES } from "#src/terrain/grid/ChunkGrid.ts";
import {
  TILE_SAMPLE_COUNT,
  TileCoord
} from "#src/terrain/grid/TileCoord.ts";
import { ChunkTextureStore } from "#src/view/textures/ChunkTextureStore.ts";
import {
  apronSamples,
  apronTexel,
  applyRandomEdit,
  knownFlags,
  rebuildStore,
  sampledApron
} from "../../helpers/apron.ts";
import { seededRandom } from "../../helpers/random.ts";
import {
  rampHeights,
  textureStoreSetup as setup
} from "../../helpers/textureStore.ts";

// CONSTANTS
const kLast = CHUNK_SAMPLES - 1;

describe("ChunkTextureStore edits", () => {
  test("an edited edge tile re-uploads its own layer and the neighbour whose apron it reaches", () => {
    const { add, terrain, store, texel, updatedLayers } = setup();
    const edited = add(0, 0, 100);
    const facing = add(1, 0, 200);
    add(0, 1, 300);
    add(-1, 0, 400);
    store.heights.clearLayerUpdates();
    const tile = new TileCoord(edited, 3, 1);
    terrain.writeTile(tile, new Float32Array(TILE_SAMPLE_COUNT).fill(-5));
    store.tilesChanged([tile]);

    const { actual, expected } = updatedLayers(edited, facing);
    assert.deepEqual(actual, expected);
    assert.equal(texel(0, 0, kLast, TILE_SAMPLES), -5);
    assert.equal(texel(1, 0, -1, TILE_SAMPLES), -5);
    assert.equal(
      texel(1, 0, -1, TILE_SAMPLES - 1),
      Math.fround(100 + kLast + (TILE_SAMPLES - 1) * 0.01)
    );
  });

  test("tiles edited together on both sides of a chunk reach its own apron and both neighbours", () => {
    const { add, terrain, store, texel } = setup();
    const edited = add(0, 0, 100);
    add(1, 0, 200);
    add(-1, 0, 400);
    const tiles = [new TileCoord(edited, 3, 1), new TileCoord(edited, 0, 2)];
    for (const tile of tiles) {
      terrain.writeTile(tile, new Float32Array(TILE_SAMPLE_COUNT).fill(-5));
    }
    store.tilesChanged(tiles);

    assert.equal(texel(1, 0, -1, TILE_SAMPLES), -5);
    assert.equal(texel(-1, 0, CHUNK_SAMPLES, 2 * TILE_SAMPLES), -5);
    assert.equal(texel(0, 0, kLast, TILE_SAMPLES), -5);
    assert.equal(texel(0, 0, 0, 2 * TILE_SAMPLES), -5);
  });

  test("editing an edge tile with no neighbour refreshes the margin", () => {
    const { add, terrain, store, texel } = setup();
    const edited = add(0, 0, 100);
    const tile = new TileCoord(edited, 3, 1);
    terrain.writeTile(tile, new Float32Array(TILE_SAMPLE_COUNT).fill(-5));
    store.tilesChanged([tile]);

    assert.equal(texel(0, 0, kLast, TILE_SAMPLES), -5);
    assert.equal(texel(0, 0, CHUNK_SAMPLES, TILE_SAMPLES), -5);
    assert.equal(texel(0, 0, CHUNK_SAMPLES + 1, TILE_SAMPLES), -5);
  });

  test("after any edit, load or unload every apron texel is the height picked at its sample", () => {
    const random = seededRandom(99);
    for (let sequence = 0; sequence < 6; sequence++) {
      const terrain = new Terrain();
      terrain.addChunk(new ChunkCoord(0, 0), { heights: rampHeights(10) });
      const store = rebuildStore(terrain);
      const steps: string[] = [];
      for (let step = 0; step < 8; step++) {
        steps.push(applyRandomEdit(random, terrain, store));
        const rebuilt = rebuildStore(terrain);
        for (const { coord } of terrain.chunks()) {
          const message = `${coord.key} after ${steps.join(", ")}`;
          assert.deepEqual(apronSamples(store, coord), apronSamples(rebuilt, coord), message);
          assert.deepEqual(apronSamples(store, coord), sampledApron(terrain, coord), message);
        }
        assert.deepEqual(store.overview.image.data, rebuilt.overview.image.data, steps.join(", "));
        assert.deepEqual(knownFlags(store), knownFlags(rebuilt), steps.join(", "));
        rebuilt.dispose();
      }
    }
  });

  test("an open corner's picked height matches the apron texel the shader reads", () => {
    const terrain = new Terrain();
    const store = new ChunkTextureStore(terrain);
    const low = terrain.addChunk(new ChunkCoord(0, 0), {
      heights: new Float32Array(CHUNK_SAMPLE_COUNT).fill(1)
    });
    const high = terrain.addChunk(new ChunkCoord(0, 1), {
      heights: new Float32Array(CHUNK_SAMPLE_COUNT).fill(9)
    });
    store.chunkAdded(low.coord);
    store.chunkAdded(high.coord);
    const shaderCorner = apronTexel(store, high.coord, CHUNK_SAMPLES, 0);

    assert.equal(shaderCorner, 1);
    assert.equal(apronTexel(store, low.coord, CHUNK_SAMPLES, CHUNK_SAMPLES), shaderCorner);
    assert.equal(surfaceHeight(terrain, kLast + 0.5, kLast + 0.5), (1 + shaderCorner) / 2);
  });
});
