// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChunkCoord,
  OVERVIEW_SAMPLE_COUNT,
  SPLAT_TEXEL_COUNT,
  SPLAT_TILE_TEXEL_COUNT,
  SplatMap,
  SplatTexels,
  Terrain,
  TileCoord
} from "#src/index.ts";
import {
  chunkAt,
  buildHeights,
  buildTerrain
} from "../helpers/terrain.ts";

// CONSTANTS
const kCoord = new ChunkCoord(0, 0);

function texel(
  indices: number[],
  weights: number[]
): SplatTexels {
  return new SplatTexels(Uint8Array.from(indices), Uint8Array.from(weights));
}

function fillTile(
  slot: number
): SplatTexels {
  return SplatTexels.uniform(SPLAT_TILE_TEXEL_COUNT, slot);
}

function overviewMaterials(
  terrain: Terrain
): number[] {
  return [...terrain.overview.materials(kCoord) ?? []];
}

describe("SplatTexels", () => {
  test("texels whose weights do not sum to 255 are refused, built or decoded", () => {
    const texels = SplatTexels.uniform(2, 3);
    const bytes = texels.encode();
    assert.deepEqual(SplatTexels.decode(bytes, 2), texels);

    bytes[bytes.length - 1] = 1;
    assert.equal(SplatTexels.decode(bytes, 2), null);
    assert.equal(SplatTexels.decode(SplatTexels.uniform(1).encode(), 2), null);
    assert.throws(() => texel([0, 0, 0, 0], [254, 0, 0, 0]), RangeError);
    assert.throws(() => texel([0, 0, 0], [255, 0, 0]), RangeError);
    assert.throws(() => texel([0, 0, 0, 0], []), RangeError);
  });

  test("blending moves a texel toward the material and keeps 255 in total", () => {
    const cases: [string, SplatTexels, slot: number, amount: number, object][] = [
      ["a new material", texel([0, 0, 0, 0], [255, 0, 0, 0]), 4, 0.25, { 0: 191, 4: 64 }],
      ["over the weakest", texel([1, 2, 3, 5], [100, 80, 60, 15]), 9, 0.2, { 1: 85, 2: 68, 3: 51, 9: 51 }],
      ["rounding up", texel([1, 2, 3, 0], [85, 85, 85, 0]), 9, 0.5, { 1: 43, 2: 43, 3: 43, 9: 126 }],
      ["at full strength", texel([1, 2, 3, 4], [64, 64, 64, 63]), 2, 1, { 2: 255 }]
    ];
    for (const [name, splat, slot, amount, expected] of cases) {
      splat.blend(0, slot, amount);
      const used = Array.from(splat.indices, (index, channel) => [index, splat.weights[channel]])
        .filter(([, weight]) => weight > 0);
      assert.deepEqual(Object.fromEntries(used), expected, name);
    }
  });
});

describe("SplatMap", () => {
  test("a written tile reads back and leaves its neighbours as they were", () => {
    const splat = new SplatMap();
    splat.writeTile(1, 2, fillTile(5));
    splat.copy().indices.fill(9);

    assert.deepEqual(splat.tile(1, 2), fillTile(5));
    assert.deepEqual(splat.tile(2, 2), fillTile(0));
    assert.deepEqual([splat.dominantSlot(32, 64), splat.dominantSlot(31, 64)], [5, 0]);
  });

  test("a tile or a whole map of the wrong size is refused", () => {
    assert.throws(() => new SplatMap().writeTile(0, 0, SplatTexels.uniform(1)), RangeError);
    assert.throws(() => new SplatMap(fillTile(0)), RangeError);
  });

  test("the dominant slot is the one with the highest weight", () => {
    assert.equal(texel([2, 7, 9, 4], [60, 120, 50, 25]).dominantSlot(0), 7);
  });
});

describe("Terrain splat", () => {
  test("splat tiles above x1 are refused, loaded or not", () => {
    const terrain = buildTerrain([0, 0]);
    const unloaded = new ChunkCoord(1, 0);
    terrain.addUnloadedChunk(unloaded, new Float32Array(OVERVIEW_SAMPLE_COUNT));
    const refusal = /splat maps only have x1 tiles/;

    assert.throws(() => terrain.writeSplatTile(new TileCoord(kCoord, 5, 0, 2), fillTile(1)), refusal);
    const tile = new TileCoord(unloaded, 5, 0, 2);
    assert.throws(() => terrain.writeOverviewSplatTile(tile, fillTile(1)), refusal);
  });

  test("the overview keeps each 16 m point's dominant material as tiles are painted", () => {
    const terrain = buildTerrain([0, 0]);
    terrain.writeSplatTile(TileCoord.fromIndex(kCoord, 2), fillTile(3));
    terrain.writeSplatTile(TileCoord.fromIndex(kCoord, 5), fillTile(6));

    assert.deepEqual(overviewMaterials(terrain), [0, 0, 3, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  test("a chunk loaded from its heights keeps the overview's materials until its splat loads", () => {
    const terrain = new Terrain();
    const stored = Uint8Array.from({ length: OVERVIEW_SAMPLE_COUNT }, (_, index) => index + 2);
    terrain.addUnloadedChunk(kCoord, new Float32Array(OVERVIEW_SAMPLE_COUNT), stored);
    terrain.writeOverviewSplatTile(TileCoord.fromIndex(kCoord, 0), fillTile(80));

    terrain.loadChunk(kCoord, { heights: buildHeights(0) });
    assert.deepEqual(overviewMaterials(terrain), [80, ...stored.subarray(1)]);

    terrain.loadSplat(kCoord, SplatTexels.uniform(SPLAT_TEXEL_COUNT, 1));
    assert.ok(overviewMaterials(terrain).every((slot) => slot === 1));

    terrain.loadChunk(kCoord, { heights: buildHeights(7) });
    assert.ok(overviewMaterials(terrain).every((slot) => slot === 1), "heights loaded again keep the splat");
    assert.equal(chunkAt(terrain).splat.dominantSlot(40, 90), 1);
  });
});
