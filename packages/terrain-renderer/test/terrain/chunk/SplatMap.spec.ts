// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import {
  SPLAT_TEXEL_COUNT,
  SPLAT_TILE_TEXEL_COUNT,
  SplatMap
} from "#src/terrain/chunk/SplatMap.ts";
import { SplatTexels } from "#src/terrain/chunk/SplatTexels.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { OVERVIEW_SAMPLE_COUNT } from "#src/terrain/grid/overviewGrid.ts";
import { TileCoord } from "#src/terrain/grid/TileCoord.ts";

function uniformTile(
  slot: number
) {
  return SplatTexels.uniform(SPLAT_TILE_TEXEL_COUNT, slot);
}

describe("SplatMap", () => {
  test("a written tile reads back and leaves its neighbours as they were", () => {
    const splat = new SplatMap();
    splat.writeTile(1, 2, uniformTile(5));

    assert.deepEqual(splat.tile(1, 2), uniformTile(5));
    assert.deepEqual(splat.tile(2, 2), uniformTile(0));
    assert.equal(splat.dominantSlot(32, 64), 5);
    assert.equal(splat.dominantSlot(31, 64), 0);
  });

  test("a tile or a whole map of the wrong size is refused", () => {
    assert.throws(() => new SplatMap().writeTile(0, 0, SplatTexels.uniform(1)), RangeError);
    assert.throws(() => new SplatMap(uniformTile(0)), RangeError);
  });

  test("the dominant slot is the one with the highest weight", () => {
    const tile = uniformTile(0);
    tile.indices.set([2, 7, 9, 4], 0);
    tile.weights.set([60, 120, 50, 25], 0);
    const splat = new SplatMap();
    splat.writeTile(0, 0, tile);

    assert.equal(splat.dominantSlot(0, 0), 7);
  });
});

describe("Terrain splat", () => {
  test("splat tiles above x1 are refused, loaded or not", () => {
    const terrain = new Terrain();
    const loaded = new ChunkCoord(0, 0);
    const unloaded = new ChunkCoord(1, 0);
    terrain.addChunk(loaded);
    terrain.addUnloadedChunk(unloaded, new Float32Array(OVERVIEW_SAMPLE_COUNT));

    assert.throws(
      () => terrain.writeSplatTile(new TileCoord(loaded, 5, 0, 2), uniformTile(1)),
      /splat maps only have x1 tiles/
    );
    assert.throws(
      () => terrain.writeOverviewSplatTile(new TileCoord(unloaded, 5, 0, 2), uniformTile(1)),
      /splat maps only have x1 tiles/
    );
    assert.equal(terrain.chunk(loaded)?.splat.dominantSlot(0, 32), 0);
  });

  test("the overview keeps each 16 m point's dominant material as tiles are painted", () => {
    const terrain = new Terrain();
    const coord = new ChunkCoord(0, 0);
    terrain.addChunk(coord);

    terrain.writeSplatTile(TileCoord.fromIndex(coord, 2), uniformTile(3));
    terrain.writeSplatTile(TileCoord.fromIndex(coord, 1), uniformTile(6));

    const materials = terrain.overview.materials(coord);
    assert.ok(materials);
    assert.deepEqual([...materials.subarray(0, 4)], [0, 6, 3, 0]);
    assert.ok(materials.subarray(4).every((slot) => slot === 0));
  });

  test("a chunk loaded from its heights keeps the overview's materials until its splat loads", () => {
    const terrain = new Terrain();
    const coord = new ChunkCoord(0, 0);
    const stored = new Uint8Array(OVERVIEW_SAMPLE_COUNT).map((_, index) => (index < 8 ? 4 : 2));
    terrain.addUnloadedChunk(coord, new Float32Array(OVERVIEW_SAMPLE_COUNT), stored);
    terrain.writeOverviewSplatTile(TileCoord.fromIndex(coord, 0), uniformTile(8));

    terrain.loadChunk(coord, { heights: new Float32Array(64 * 64) });
    const materials = terrain.overview.materials(coord);
    assert.ok(materials);
    assert.deepEqual([...materials], [8, ...stored.subarray(1)]);

    terrain.loadSplat(coord, SplatTexels.uniform(SPLAT_TEXEL_COUNT, 1));
    const splatted = terrain.overview.materials(coord);
    assert.ok(splatted);
    assert.ok(splatted.every((slot) => slot === 1));
  });

  test("a chunk whose splat loaded first keeps it when its heights load after", () => {
    const terrain = new Terrain();
    const coord = new ChunkCoord(0, 0);
    terrain.addChunk(coord, { heights: new Float32Array(64 * 64) });
    terrain.loadSplat(coord, SplatTexels.uniform(SPLAT_TEXEL_COUNT, 3));

    terrain.loadChunk(coord, { heights: new Float32Array(64 * 64).fill(7) });

    const chunk = terrain.chunk(coord);
    assert.ok(chunk);
    assert.equal(chunk.splat.dominantSlot(40, 90), 3);
    const materials = terrain.overview.materials(coord);
    assert.ok(materials);
    assert.ok(materials.every((slot) => slot === 3));
    assert.equal(terrain.sampleAt(10, 10), 7);
  });
});
