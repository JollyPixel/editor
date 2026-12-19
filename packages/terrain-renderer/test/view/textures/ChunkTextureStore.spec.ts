// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { MAX_CHUNK_CAPACITY } from "#src/terrain/ChunkPlacement.ts";
import {
  ChunkTextureStore,
  LOOKUP_SIZE,
  TIER_LAYER_STRIDE
} from "#src/view/textures/ChunkTextureStore.ts";
import { textureStoreSetup as setup } from "../../helpers/textureStore.ts";

// CONSTANTS
const kLast = CHUNK_SAMPLES - 1;

describe("ChunkTextureStore", () => {
  test("a chunk's samples land inside the apron of its own layer, named in the lookup", () => {
    const { add, store, lookupEntry, texel } = setup();
    const coord = add(-3, 2, 100);

    const layer = store.layer(coord);
    assert.ok(layer !== undefined);
    assert.deepEqual(lookupEntry(coord), [layer + 1, -3, 2]);
    assert.ok(store.heights.layerUpdates.has(layer));
    assert.equal(texel(-3, 2, 0, 0), 100);
    assert.equal(texel(-3, 2, kLast, 7), Math.fround(100 + kLast + 0.07));
  });

  test("the apron reads the neighbours' edge samples", () => {
    const { add, texel } = setup();
    add(0, 0, 100);
    add(1, 0, 200);
    add(0, 1, 300);
    add(1, 1, 400);

    assert.equal(texel(0, 0, CHUNK_SAMPLES, 5), Math.fround(200 + 0.05));
    assert.equal(texel(0, 0, 5, CHUNK_SAMPLES), 305);
    assert.equal(texel(0, 0, CHUNK_SAMPLES, CHUNK_SAMPLES), 400);
    assert.equal(texel(1, 0, -1, 5), Math.fround(100 + kLast + 0.05));
  });

  test("without a neighbour the apron repeats the chunk's outer samples", () => {
    const { add, texel } = setup();
    add(0, 0, 100);

    assert.equal(texel(0, 0, -1, 5), texel(0, 0, 0, 5));
    assert.equal(texel(0, 0, CHUNK_SAMPLES, 5), texel(0, 0, kLast, 5));
    assert.equal(texel(0, 0, 5, -1), texel(0, 0, 5, 0));
    assert.equal(texel(0, 0, -1, -1), texel(0, 0, 0, 0));
  });

  test("adding a chunk re-uploads the neighbours whose apron faces it", () => {
    const { add, store, texel, updatedLayers } = setup();
    const origin = add(0, 0, 100);
    const diagonal = add(1, 1, 400);
    add(-5, -5);
    store.heights.clearLayerUpdates();
    const added = add(1, 0, 200);

    const { actual, expected } = updatedLayers(added, origin, diagonal);
    assert.deepEqual(actual, expected);
    assert.equal(texel(0, 0, CHUNK_SAMPLES, 5), Math.fround(200 + 0.05));
    assert.equal(texel(1, 1, 5, -1), Math.fround(200 + 5 + kLast * 0.01));
  });

  test("a diagonal neighbour fills the facing corner of the apron", () => {
    const { add, texel } = setup();
    add(0, 0, 100);
    add(-1, -1, 500);

    assert.equal(texel(0, 0, -1, -1), Math.fround(500 + kLast + kLast * 0.01));
  });

  test("removing a chunk frees its slot and layer, and its neighbours fall back to their own edge", () => {
    const { add, remove, store, lookupEntry, texel } = setup();
    add(0, 0, 100);
    const removed = add(1, 0, 200);
    const layer = store.layer(removed);
    remove(1, 0);

    assert.deepEqual(lookupEntry(removed), [0, 0, 0]);
    assert.equal(texel(0, 0, CHUNK_SAMPLES, 5), texel(0, 0, kLast, 5));
    assert.equal(store.layer(add(5, 5)), layer);
  });

  test("removing a chunk refreshes the margin a diagonal neighbour borrowed through a missing chunk", () => {
    const { add, remove, texel } = setup();
    add(2, 0, 100);
    add(1, 1, 300);
    const borrowed = texel(2, 0, -2, kLast);
    remove(1, 1);

    assert.equal(borrowed, 300 + kLast - 1);
    assert.equal(texel(2, 0, -2, kLast), texel(2, 0, 0, kLast));
  });

  test("a chunk sharing a lookup slot with another is refused", () => {
    const { add, store } = setup();
    add(0, 0);

    assert.throws(() => add(LOOKUP_SIZE, 0), RangeError);
    assert.equal(store.size, 1);
  });

  test("a chunk added twice is refused as already in the view", () => {
    const { add, store } = setup();
    const coord = add(1, 2);

    assert.throws(() => store.chunkAdded(coord), /Chunk 1,2 is already in the view/);
    assert.equal(store.size, 1);
  });

  test("a chunk still in the terrain cannot leave the view", () => {
    const { add, store, lookupEntry } = setup();
    const coord = add(1, 2);

    assert.throws(() => store.chunkRemoved(coord), /Chunk 1,2 must leave the terrain/);
    const layer = store.layer(coord);
    assert.ok(layer !== undefined);
    assert.deepEqual(lookupEntry(coord), [layer + 1, 1, 2]);
  });

  test("a chunk missing from the terrain is refused without claiming a layer or slot", () => {
    const { store, lookupEntry } = setup();
    const coord = new ChunkCoord(2, 2);

    assert.throws(() => store.chunkAdded(coord));
    assert.equal(store.size, 0);
    assert.deepEqual(lookupEntry(coord), [0, 0, 0]);
  });

  test("clear empties the lookup and every layer", () => {
    const { add, store, lookupEntry } = setup();
    const coord = add(1, 1);
    store.clear();

    assert.equal(store.size, 0);
    assert.deepEqual(lookupEntry(coord), [0, 0, 0]);
  });

  test("holds as many loaded chunks as its capacity, one layer each", () => {
    const terrain = new Terrain();
    const store = new ChunkTextureStore(terrain, { capacity: 300 });
    for (let x = 0; x < 301; x++) {
      terrain.addChunk(new ChunkCoord(x % 20, Math.floor(x / 20)));
    }
    const coords = [...terrain.chunks()].map(({ coord }) => coord);
    for (const coord of coords.slice(0, 300)) {
      store.chunkAdded(coord);
    }

    assert.equal(store.size, 300);
    assert.equal(store.splat.image.depth, 300);
    assert.throws(() => store.chunkAdded(coords[300]), RangeError);
  });

  test("a lookup entry keeps the base layer apart from the refined layer at any capacity", () => {
    assert.ok(TIER_LAYER_STRIDE > MAX_CHUNK_CAPACITY + 1);
  });
});
