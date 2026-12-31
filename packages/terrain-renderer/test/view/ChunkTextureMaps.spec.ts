// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChunkCoord,
  HOLE_BYTES,
  HOLE_TILE_BYTES,
  LOOKUP_SIZE,
  OVERVIEW_SAMPLE_COUNT,
  SPLAT_CHANNELS,
  SPLAT_TEXEL_COUNT,
  SPLAT_TEXELS,
  SPLAT_TILE_TEXEL_COUNT,
  SplatTexels,
  TileCoord
} from "#src/index.ts";
import {
  HIGHLIGHT_FLAG,
  OVERVIEW_TEXTURE_SIZE,
  SPLAT_WEIGHT_ROW,
  type ChunkTextureStore
} from "#src/view/textures/ChunkTextureStore.ts";
import { buildHeights } from "../helpers/terrain.ts";
import {
  findLayers,
  lookupEntry,
  storeSetup
} from "../helpers/textureStore.ts";

// CONSTANTS
const kOrigin = new ChunkCoord(0, 0);

function overviewTexel(
  store: ChunkTextureStore,
  x: number,
  z: number
): number[] {
  const start = (z * OVERVIEW_TEXTURE_SIZE + x) * 4;

  return [...(store.overview.image.data as Float32Array).subarray(start, start + 4)];
}

function holeAt(
  x: number,
  z: number
): Uint8Array {
  const holes = new Uint8Array(HOLE_BYTES);
  const index = z * 64 + x;
  holes[index >> 3] = 1 << (index & 7);

  return holes;
}

function holeCells(
  store: ChunkTextureStore,
  coord: ChunkCoord
): string[] {
  const start = (store.layer(coord) ?? NaN) * 128 * 64;
  const cells = (store.holes.image.data as Uint8Array).subarray(start, start + 128 * 64);

  return Array.from(cells.entries())
    .filter(([, hole]) => hole !== 0)
    .map(([index]) => `${index % 128},${Math.floor(index / 128)}`);
}

describe("ChunkTextureStore maps", () => {
  test("highlighted chunks are flagged in the lookup, loaded or not, across reloads, until replaced", () => {
    const { terrain, store, add } = storeSetup();
    const coords = [add(0, 0), new ChunkCoord(1, 0), add(2, 0)];
    const [loaded, unloaded, plain] = coords;
    function known(): number[] {
      return coords.map((coord) => lookupEntry(store, coord)[3]);
    }
    terrain.addUnloadedChunk(unloaded, new Float32Array(OVERVIEW_SAMPLE_COUNT));
    store.overviewChanged([unloaded]);

    store.highlight([loaded, unloaded]);
    assert.deepEqual(known(), [1 + HIGHLIGHT_FLAG, 1 + HIGHLIGHT_FLAG, 1]);
    terrain.unloadChunk(loaded);
    store.chunkRemoved(loaded);
    assert.deepEqual(known(), [1 + HIGHLIGHT_FLAG, 1 + HIGHLIGHT_FLAG, 1]);
    store.highlight([plain]);
    assert.deepEqual(known(), [1, 1, 1 + HIGHLIGHT_FLAG]);
  });

  test("each hole level marks the cell over a hole quad, and filling a tile uploads only its chunk", () => {
    const { terrain, store } = storeSetup();
    const neighbour = new ChunkCoord(1, 0);
    for (const coord of [kOrigin, neighbour]) {
      terrain.addChunk(coord, { holes: holeAt(37, 5) });
      store.chunkAdded(coord);
    }
    const pyramid = ["126,0", "125,0", "122,0", "116,0", "105,1", "82,2", "37,5"];
    assert.deepEqual(holeCells(store, kOrigin).sort(), pyramid.toSorted());

    store.holes.clearLayerUpdates();
    const tile = TileCoord.containing(37, 5);
    terrain.writeHoleTile(tile, new Uint8Array(HOLE_TILE_BYTES));
    store.holesChanged([tile]);
    assert.deepEqual(holeCells(store, kOrigin), []);
    assert.deepEqual(holeCells(store, neighbour).sort(), pyramid.toSorted());
    assert.deepEqual(store.holes.layerUpdates, findLayers(store, kOrigin));
  });

  test("a chunk's splat fills its own layer, and a painted tile uploads it again", () => {
    const { terrain, store } = storeSetup();
    terrain.addChunk(kOrigin, { splat: SplatTexels.uniform(SPLAT_TEXEL_COUNT, 2) });
    store.chunkAdded(kOrigin);
    store.splat.clearLayerUpdates();
    const tile = TileCoord.fromIndex(kOrigin, 0);
    terrain.writeSplatTile(tile, SplatTexels.uniform(SPLAT_TILE_TEXEL_COUNT, 7));
    store.splatChanged([tile]);
    const { data, width, height } = store.splat.image;
    const start = (store.layer(kOrigin) ?? NaN) * width * height * SPLAT_CHANNELS;
    const layer = (data as Uint8Array).subarray(start);
    const weights = SPLAT_WEIGHT_ROW * SPLAT_TEXELS * SPLAT_CHANNELS;

    assert.deepEqual([layer[0], layer[weights], layer[40 * SPLAT_CHANNELS]], [7, 255, 2]);
    assert.deepEqual(store.splat.layerUpdates, findLayers(store, kOrigin));
    assert.equal(overviewTexel(store, 0, 0)[1], 7);
  });

  test("an unloaded chunk shows its materials and the slope across its neighbours, until it leaves", () => {
    const { terrain, store } = storeSetup();
    const next = new ChunkCoord(1, 0);
    const slope = buildHeights((column, row) => column * 8 + row * 4, 4);
    terrain.addUnloadedChunk(kOrigin, slope);
    store.overviewChanged([kOrigin]);
    assert.deepEqual(overviewTexel(store, 1, 1), [12, 0, 0.5, 0.25]);
    assert.deepEqual(overviewTexel(store, 3, 1), [28, 0, 0.25, 0.25]);

    const materials = new Uint8Array(OVERVIEW_SAMPLE_COUNT).map((_, index) => index + 3);
    terrain.addUnloadedChunk(next, slope.map((height) => height + 32), materials);
    store.overviewChanged([next]);
    assert.deepEqual([3, 4, 5].map((x) => overviewTexel(store, x, 1)), [
      [28, 0, 0.5, 0.25],
      [36, 7, 0.5, 0.25],
      [44, 8, 0.5, 0.25]
    ]);
    terrain.removeChunk(next);
    store.overviewChanged([next]);
    assert.deepEqual(overviewTexel(store, 4, 1), [0, 0, 0, 0]);
  });

  test("once uploaded whole, an overview change uploads only its chunk row and the rows beside it", () => {
    const { store, add } = storeSetup();
    const { overview } = store;
    const [corner, coord] = [add(0, 0), add(2, 5)];
    function updates(
      changed: ChunkCoord
    ): Set<number> {
      overview.clearLayerUpdates();
      store.overviewChanged([changed]);

      return new Set(overview.layerUpdates);
    }
    assert.deepEqual(updates(coord), new Set());

    overview.onUpdate?.(overview);
    assert.deepEqual(updates(coord), new Set([4, 5, 6]));
    assert.deepEqual(updates(corner), new Set([0, 1, LOOKUP_SIZE - 1]));
    store.clear();
    assert.deepEqual(updates(coord), new Set());
  });
});
