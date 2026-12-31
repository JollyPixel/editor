// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  ChunkCoord,
  HEIGHT_RANGE,
  HeightRange,
  HOLE_BYTES,
  HOLE_TILE_BYTES,
  OVERVIEW_SAMPLE_COUNT,
  SPLAT_TEXEL_COUNT,
  SPLAT_TILE_TEXEL_COUNT,
  SplatTexels,
  Terrain,
  TILE_SAMPLE_COUNT,
  TileCoord
} from "#src/index.ts";
import { BORDER_SAMPLES } from "#src/terrain/sampling/SampleBlock.ts";
import {
  randomInteger,
  seededRandom
} from "../helpers/random.ts";
import {
  buildHeights,
  ramp,
  samplesAround,
  buildTerrain
} from "../helpers/terrain.ts";

// CONSTANTS
const kCoord = new ChunkCoord(0, 0);
const kLast = CHUNK_SAMPLES - 1;

describe("Terrain", () => {
  test("a new chunk extends the nearest heights already there, or starts flat", () => {
    const cases: [string, Terrain, ChunkCoord, [number, number, number][]][] = [
      ["first", new Terrain(), kCoord, [[0, 0, 0], [kLast, kLast, 0]]],
      ["on +X", buildTerrain([0, 0, ramp]), new ChunkCoord(1, 0), [[0, 0, 63], [40, 17, 913]]],
      ["on -Z", buildTerrain([0, 0, ramp]), new ChunkCoord(0, -1), [[5, 0, 5], [5, kLast, 5]]],
      ["far away", buildTerrain([-9, 0, 1], [0, 0, ramp]), new ChunkCoord(7, 0), [[0, 10, kLast + 500]]],
      ["below before left", buildTerrain([0, -1, 5], [-1, 0, 9]), kCoord, [[0, 0, 5], [0, 2, 9]]]
    ];
    for (const [name, terrain, coord, samples] of cases) {
      const chunk = terrain.addChunk(coord);
      for (const [x, z, height] of samples) {
        assert.equal(chunk.height(x, z), height, `${name} at ${x},${z}`);
      }
    }
  });

  test("sampleAt reads across chunk edges, repeats the outer samples beside them, and is 0 beyond", () => {
    const terrain = buildTerrain([0, 0, ramp], [-1, 0, ramp]);
    terrain.addUnloadedChunk(new ChunkCoord(7, 0), new Float32Array(OVERVIEW_SAMPLE_COUNT).fill(4));
    const samples = [[-1, 3], [0, 3], [CHUNK_SAMPLES + 1, 10], [450, 10], [600, 10]];

    assert.deepEqual(samples.map(([x, z]) => terrain.sampleAt(x, z)), [kLast + 150, 150, kLast + 500, 4, 0]);
    assert.equal(new Terrain().sampleAt(12, -40), 0);
  });

  test("seeded chunks added next to the terrain keep every height it shows", () => {
    const random = seededRandom(2024);
    function noise(): number {
      return randomInteger(random, -700, 700) / 7;
    }
    for (let layout = 0; layout < 12; layout++) {
      const terrain = buildTerrain([1, 1, noise]);
      for (let index = 0; index < 4; index++) {
        const coord = new ChunkCoord(randomInteger(random, 0, 3), randomInteger(random, 0, 3));
        if (!terrain.has(coord)) {
          terrain.addChunk(coord, { heights: buildHeights(noise) });
        }
      }
      for (let index = 0; index < 3; index++) {
        const coord = new ChunkCoord(randomInteger(random, -1, 4), randomInteger(random, -1, 4));
        if (terrain.has(coord) || terrain.sampleBlock(coord).heightRange === null) {
          continue;
        }
        const chunks = [...terrain.chunks()];
        const shown = chunks.map((chunk) => samplesAround(terrain, chunk.coord, BORDER_SAMPLES));
        const own = samplesAround(terrain, coord);
        const added = terrain.addChunk(coord);

        assert.deepEqual(added.copyHeights(), own, `chunk ${coord.key} keeps its sampled heights`);
        chunks.forEach((chunk, position) => assert.deepEqual(
          samplesAround(terrain, chunk.coord, BORDER_SAMPLES),
          shown[position],
          `adding ${coord.key} keeps the border chunk ${chunk.coord.key} shows`
        ));
      }
    }
  });

  test("heights outside the height range are refused", () => {
    const terrain = new Terrain();
    for (const height of [HEIGHT_RANGE.max + 1, NaN]) {
      const heights = buildHeights((x) => (x === 10 ? height : 0));
      assert.throws(() => terrain.addChunk(kCoord, { heights }), RangeError);
    }
    assert.equal(terrain.size, 0);

    const chunk = terrain.addChunk(kCoord);
    const heights = new Float32Array(TILE_SAMPLE_COUNT);
    heights[3] = Infinity;
    assert.throws(() => terrain.writeTile(new TileCoord(kCoord, 0, 0), heights), RangeError);
    assert.equal(chunk.height(3, 0), 0);
  });

  test("a chunk keeps a copy of the heights it was given", () => {
    const heights = buildHeights(ramp);
    const chunk = new Terrain().addChunk(kCoord, { heights });
    heights[0] = 999;
    chunk.copyHeights()[1] = 999;

    assert.deepEqual([chunk.height(0, 0), chunk.height(1, 0)], [0, 1]);
  });

  test("touches is true only for a 4-neighbour of an existing chunk", () => {
    const terrain = buildTerrain([0, 0]);

    assert.equal(terrain.touches(new ChunkCoord(0, 1)), true);
    assert.equal(terrain.touches(new ChunkCoord(1, 1)), false);
  });

  test("writeTile replaces one tile's samples and returns the ones it held", () => {
    const terrain = buildTerrain([0, 0, ramp]);
    const flat = new Float32Array(TILE_SAMPLE_COUNT).fill(-7);
    const previous = terrain.writeTile(new TileCoord(kCoord, 2, 1), flat);
    const chunk = terrain.chunk(kCoord);

    assert.deepEqual(previous, buildHeights((x, z) => ramp(32 + x, 16 + z), 16));
    assert.deepEqual(chunk?.tileHeights(2, 1), flat);
    assert.deepEqual(
      chunk?.copyHeights(),
      buildHeights((x, z) => (x >= 32 && x < 48 && z >= 16 && z < 32 ? -7 : ramp(x, z)))
    );
    assert.deepEqual(chunk?.heightRange, new HeightRange(-7, ramp(kLast, kLast)));
  });

  test("a chunk is added once, and only a loaded chunk can be written", () => {
    const terrain = buildTerrain([2, 3]);
    const samples = new Float32Array(OVERVIEW_SAMPLE_COUNT);
    terrain.addUnloadedChunk(kCoord, samples);
    const tile = new TileCoord(kCoord, 0, 0);
    const splat = SplatTexels.uniform(SPLAT_TILE_TEXEL_COUNT);

    for (const coord of [kCoord, new ChunkCoord(2, 3)]) {
      assert.throws(() => terrain.addChunk(coord), /already exists/);
      assert.throws(() => terrain.addUnloadedChunk(coord, samples), /already exists/);
    }
    const loaded = new TileCoord(new ChunkCoord(2, 3), 0, 0);
    const heights = buildHeights(0);
    assert.throws(() => terrain.loadChunk(new ChunkCoord(9, 9), { heights }), /9,9 does not exist/);
    assert.throws(() => terrain.writeOverviewSplatTile(loaded, splat), /is loaded/);
    const writes = [
      () => terrain.writeTile(tile, new Float32Array(TILE_SAMPLE_COUNT)),
      () => terrain.writeHoleTile(tile, new Uint8Array(HOLE_TILE_BYTES)),
      () => terrain.writeSplatTile(tile, splat),
      () => terrain.changeTier(kCoord, buildHeights(0, 128)),
      () => terrain.loadSplat(kCoord, SplatTexels.uniform(SPLAT_TEXEL_COUNT)),
      () => terrain.loadHoles(kCoord, new Uint8Array(HOLE_BYTES))
    ];
    for (const write of writes) {
      assert.throws(write, /0,0 is not loaded/, `${write}`);
    }
  });
});
