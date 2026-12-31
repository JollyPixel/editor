// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChunkCoord,
  LOOKUP_SIZE,
  OVERVIEW_SAMPLE_COUNT,
  TILE_SAMPLE_COUNT,
  TileCoord,
  type ChunkTier,
  type Terrain
} from "#src/index.ts";
import { MAX_CHUNK_CAPACITY } from "#src/terrain/ChunkPlacement.ts";
import {
  ChunkTextureStore,
  TIER_LAYER_STRIDE
} from "#src/view/textures/ChunkTextureStore.ts";
import {
  APRON_MARGIN,
  apronSize
} from "#src/view/textures/heightApron.ts";
import {
  randomInteger,
  seededRandom,
  type Random
} from "../helpers/random.ts";
import {
  buildHeights,
  retier,
  samplesAround
} from "../helpers/terrain.ts";
import {
  findLayers,
  lookupEntry,
  storeSetup
} from "../helpers/textureStore.ts";

// CONSTANTS
const kOrigin = new ChunkCoord(0, 0);

type Triple = [x: number, z: number, height: number];

function apron(
  store: ChunkTextureStore,
  coord: ChunkCoord
): Float32Array {
  const entry = store.tierLayer(coord);
  assert.ok(entry);
  const { tier, layer } = entry;
  const texels = apronSize(tier) ** 2;
  const { heights } = tier === 1 ? store : store.refinedArrays(tier);

  return (heights.image.data as Float32Array).slice(layer * texels, (layer + 1) * texels);
}

function texel(
  store: ChunkTextureStore,
  coord: ChunkCoord,
  x: number,
  z: number
): number {
  const samples = apron(store, coord);

  return samples[(z + APRON_MARGIN) * Math.sqrt(samples.length) + x + APRON_MARGIN];
}

function listKnown(
  store: ChunkTextureStore
): Float32Array {
  return (store.lookup.image.data as Float32Array).filter((_, index) => index % 4 === 3);
}

function refine(
  { terrain, store }: ReturnType<typeof storeSetup>,
  coord: ChunkCoord,
  tier: ChunkTier
): void {
  retier(terrain, coord, tier);
  store.tilesChanged(TileCoord.all(coord));
}

function editAtRandom(
  random: Random,
  terrain: Terrain,
  store: ChunkTextureStore
): string {
  function pick(
    coords: ChunkCoord[]
  ): ChunkCoord {
    return coords[randomInteger(random, 0, coords.length - 1)];
  }
  function heights(): Float32Array {
    return buildHeights(() => randomInteger(random, -400, 400) / 8);
  }
  const loaded = Array.from(terrain.chunks(), ({ coord }) => coord);
  const unloaded = [...terrain.overview.coords()].filter((coord) => !terrain.has(coord));
  const action = randomInteger(random, 0, 6);
  if (action < 2 && loaded.length > 1) {
    const coord = pick(loaded);
    terrain[action === 0 ? "removeChunk" : "unloadChunk"](coord);
    store.chunkRemoved(coord);
  }
  else if (action === 2) {
    const tiles = Array.from({ length: randomInteger(random, 1, 4) }, () => (
      TileCoord.fromIndex(pick(loaded), randomInteger(random, 0, 15))
    ));
    for (const tile of tiles) {
      terrain.writeTile(tile, heights().subarray(0, TILE_SAMPLE_COUNT));
    }
    store.tilesChanged(tiles);
  }
  else if (action === 3 && unloaded.length > 0) {
    const coord = pick(unloaded);
    terrain.loadChunk(coord, { heights: heights() });
    store.chunkAdded(coord);
  }
  else if (action === 4 && unloaded.length > 0) {
    const coord = pick(unloaded);
    terrain.writeOverview(coord, heights().subarray(0, OVERVIEW_SAMPLE_COUNT));
    store.overviewChanged([coord]);
  }
  else {
    const coord = new ChunkCoord(randomInteger(random, -1, 2), randomInteger(random, -1, 2));
    if (!terrain.knows(coord)) {
      terrain.addChunk(coord, { heights: action === 5 ? heights() : undefined });
      store.chunkAdded(coord);
    }
  }

  return `${action}`;
}

describe("ChunkTextureStore heights", () => {
  test("a chunk's apron holds its neighbours' edge samples, or repeats its own where there is none", () => {
    const cases: [chunks: Triple[], texels: Triple[]][] = [
      [[[-3, 2, 100]], [[0, 0, 100], [63, 7, 163.07], [-1, 5, 100.05], [64, 5, 163.05], [5, -1, 105]]],
      [[[0, 0, 100]], [[-1, -1, 100]]],
      [[[0, 0, 100], [1, 0, 200], [0, 1, 300]], [[64, 5, 200.05], [5, 64, 305]]],
      [[[0, 0, 100], [1, 1, 400]], [[64, 64, 400]]],
      [[[0, 0, 100], [-1, -1, 500]], [[-1, -1, 563.63]]],
      [[[2, 0, 100], [1, 1, 300]], [[-2, 63, 362]]],
      [[[0, 1, 9], [0, 0, 1]], [[64, 0, 64.63]]],
      [[[0, 0, 1], [0, 1, 9]], [[64, 64, 64.63]]]
    ];
    for (const [chunks, texels] of cases) {
      const { store, add } = storeSetup();
      const [coord] = chunks.map((chunk) => add(...chunk));
      for (const [x, z, height] of texels) {
        assert.equal(texel(store, coord, x, z), Math.fround(height), `${x},${z} beside ${chunks.join(" ")}`);
      }
    }
  });

  test("after any edit, load or unload the textures hold what a store built from the terrain holds", () => {
    const random = seededRandom(99);
    for (let sequence = 0; sequence < 6; sequence++) {
      const { terrain, store, add } = storeSetup({ capacity: 16 });
      add(0, 0, 10);
      let steps = "";
      for (let step = 0; step < 8; step++) {
        steps += editAtRandom(random, terrain, store);
        const rebuilt = new ChunkTextureStore(terrain, { capacity: 16 });
        for (const { coord } of terrain.chunks()) {
          rebuilt.chunkAdded(coord);
          const sampled = samplesAround(terrain, coord, APRON_MARGIN);
          assert.deepEqual(apron(store, coord), sampled, `${coord.key} after ${steps}`);
        }
        rebuilt.overviewChanged([...terrain.overview.coords()].filter((coord) => !terrain.has(coord)));
        assert.deepEqual(store.overview.image.data, rebuilt.overview.image.data, steps);
        assert.deepEqual(listKnown(store), listKnown(rebuilt), steps);
        rebuilt.dispose();
      }
    }
  });

  test("adding a chunk or editing its edge uploads only the layers whose apron changed", () => {
    const { terrain, store, add } = storeSetup();
    const origin = add(0, 0, 100);
    const diagonal = add(1, 1, 400);
    add(-1, 0);
    store.heights.clearLayerUpdates();
    const added = add(1, 0, 200);
    assert.deepEqual(store.heights.layerUpdates, findLayers(store, added, origin, diagonal));

    store.heights.clearLayerUpdates();
    const tile = new TileCoord(origin, 3, 1);
    terrain.writeTile(tile, new Float32Array(TILE_SAMPLE_COUNT).fill(-5));
    store.tilesChanged([tile]);
    assert.deepEqual(store.heights.layerUpdates, findLayers(store, origin, added));
  });

  test("a chunk holds one layer named in the lookup until it leaves, up to the store's capacity", () => {
    const { terrain, store, add } = storeSetup({ capacity: 2 });
    add(0, 0);
    const removed = add(-3, 2);
    const layer = store.layer(removed);
    assert.deepEqual(lookupEntry(store, removed), [(layer ?? NaN) + 1, -3, 2, 1]);
    assert.deepEqual([store.size, store.splat.image.depth], [2, 2]);
    assert.throws(() => add(5, 5), /at most 2 chunks/);

    terrain.removeChunk(removed);
    store.chunkRemoved(removed);
    assert.deepEqual(lookupEntry(store, removed), [0, 0, 0, 0]);
    assert.equal(store.layer(add(6, 6)), layer);
    store.clear();
    assert.deepEqual([store.size, lookupEntry(store, kOrigin)], [0, [0, 0, 0, 0]]);
  });

  test("refuses a chunk it cannot place or drop, and stays as it was", () => {
    const { store, add } = storeSetup();
    const coord = add(1, 2);
    const entry = lookupEntry(store, coord);

    assert.throws(() => add(1 + LOOKUP_SIZE, 2), /shares its lookup slot/);
    assert.throws(() => store.chunkAdded(coord), /1,2 is already in the view/);
    assert.throws(() => store.chunkRemoved(coord), /1,2 must leave the terrain/);
    assert.throws(() => store.chunkAdded(kOrigin), /0,0 does not exist/);
    assert.deepEqual([store.size, lookupEntry(store, coord)], [1, entry]);
    assert.deepEqual(lookupEntry(store, kOrigin), [0, 0, 0, 0]);
  });
});

describe("ChunkTextureStore tiers", () => {
  test("a refined chunk moves to its tier's array, and coarsening frees its layer", () => {
    const replaced: number[] = [];
    const setup = storeSetup({ replaced: (tier) => replaced.push(tier) });
    const { store, add } = setup;
    const [coarse, fine, other] = [0, 1, 2].map((x) => add(x, 0, x * 100));
    const placeholder = store.refinedArrays(2).heights;

    refine(setup, fine, 2);
    assert.notEqual(store.refinedArrays(2).heights, placeholder);
    assert.deepEqual([store.tierLayer(fine), store.tierLayer(coarse)?.tier], [{ tier: 2, layer: 0 }, 1]);
    assert.deepEqual(lookupEntry(store, fine), [(store.layer(fine) ?? NaN) + 1, 1, 0, 2]);
    assert.deepEqual([texel(store, fine, 1, 0), texel(store, fine, -1, 0)], [100.5, (63 + 100) / 2]);
    assert.equal(texel(store, fine, -2, 3), Math.fround(63 + 0.015));

    refine(setup, fine, 1);
    refine(setup, other, 2);
    assert.deepEqual(store.tierLayer(fine), { tier: 1, layer: store.layer(fine) });
    assert.deepEqual([store.tierLayer(other), replaced], [{ tier: 2, layer: 0 }, [2]]);
    assert.ok(TIER_LAYER_STRIDE > MAX_CHUNK_CAPACITY + 1, "a lookup entry holds both layers");
  });

  test("growing a tier's arrays keeps and uploads the layers copied into them", () => {
    const setup = storeSetup();
    const { store, add } = setup;
    const coords = [0, 2, 4, 6, 8].map((x) => add(x, 0, x));
    for (const coord of coords) {
      refine(setup, coord, 2);
    }
    const { heights, holes } = store.refinedArrays(2);

    assert.deepEqual(coords.map((coord) => texel(store, coord, 0, 0)), [0, 2, 4, 6, 8]);
    assert.deepEqual([...heights.layerUpdates].sort(), [0, 1, 2, 3, 4]);
    assert.deepEqual([...holes.layerUpdates].sort(), [0, 1, 2, 3, 4]);
  });
});
