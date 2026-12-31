// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChunkCoord,
  chunkOverview,
  Terrain,
  TILE_SAMPLE_COUNT,
  TileCoord
} from "#src/index.ts";
import {
  chunkAt,
  buildHeights,
  ramp,
  buildTerrain,
  type HeightAt
} from "../helpers/terrain.ts";

// CONSTANTS
const kChunk = new ChunkCoord(1, 0);

function spike(
  x: number,
  z: number
): number {
  return x === 21 && z === 13 ? 40 : 0;
}

function gridSamples(
  height: HeightAt
): Float32Array {
  return buildHeights(height, 4);
}

describe("OverviewMap", () => {
  test("holds the heights at the 16 m grid points, and how far the ground strays between them", () => {
    const { overview } = buildTerrain([1, 0, ramp], [3, 0, spike]);
    const spiky = new ChunkCoord(3, 0);
    const slope = overview.detail(kChunk);
    const stray = overview.detail(spiky);

    assert.deepEqual(overview.samples(kChunk), gridSamples((column, row) => ramp(column, row) * 16));
    assert.deepEqual(overview.samples(spiky), gridSamples(0));
    assert.ok(slope && slope.height < 1e-3 && slope.angle < 1e-3);
    assert.ok(stray && stray.height > 30 && stray.angle > 45);
    const points = [[80, 0], [79, 0], [80, 1], [0, 0]];
    assert.deepEqual(points.map(([x, z]) => overview.heightAt(x, z)), [16, undefined, undefined, undefined]);
  });

  test("lists each known chunk with copies of its samples and materials", () => {
    const { overview } = buildTerrain([1, 0, ramp]);
    const expected = {
      coord: kChunk,
      samples: overview.samples(kChunk),
      materials: overview.materials(kChunk),
      detail: overview.detail(kChunk)
    };
    const [entry] = overview.entries();
    assert.deepEqual([...overview.entries()], [expected]);

    entry?.samples.fill(9);
    entry?.materials.fill(9);
    assert.deepEqual([...overview.entries()], [expected]);
  });

  test("measures a loaded chunk from its latest heights, an unloaded one from its heights at unload", () => {
    const terrain = buildTerrain([1, 0, 0]);
    const chunk = chunkAt(terrain, kChunk);
    for (const [tileX, tileZ, index, height] of [[1, 1, 0, 25], [0, 2, 17, 30], [3, 1, 17, -12]]) {
      const heights = new Float32Array(TILE_SAMPLE_COUNT);
      heights[index] = height;
      terrain.writeTile(new TileCoord(kChunk, tileX, tileZ), heights);
      const { samples, detail } = chunkOverview(chunk);
      assert.deepEqual(terrain.overview.samples(kChunk), samples);
      assert.deepEqual(terrain.overview.detail(kChunk), detail);
      assert.ok(detail.height > 20);
    }

    terrain.writeTile(new TileCoord(kChunk, 2, 0), new Float32Array(TILE_SAMPLE_COUNT).fill(40));
    const atUnload = chunkOverview(chunk).detail;
    terrain.unloadChunk(kChunk);
    chunk.writeTile(1, 1, new Float32Array(TILE_SAMPLE_COUNT).fill(90));
    assert.deepEqual(terrain.overview.detail(kChunk), atUnload);
    terrain.removeChunk(kChunk);
    assert.equal(terrain.overview.size, 0);
  });

  test("an unloaded chunk keeps its samples and measure until samples written whole replace them", () => {
    const terrain = buildTerrain([1, 0, spike]);
    const measured = terrain.overview.detail(kChunk);
    const written = gridSamples((column, row) => column + row);
    assert.throws(() => terrain.writeOverview(kChunk, written), /is loaded/);
    terrain.unloadChunk(kChunk);

    assert.deepEqual([terrain.has(kChunk), terrain.knows(kChunk)], [false, true]);
    assert.deepEqual(terrain.overview.detail(kChunk), measured);
    assert.equal(terrain.writeOverview(kChunk, written), true);
    assert.equal(terrain.writeOverview(kChunk, new Float32Array(3)), false);
    assert.deepEqual(terrain.overview.samples(kChunk), written);
    assert.equal(terrain.overview.detail(kChunk), undefined);
    terrain.writeOverview(kChunk, written, { height: 5, angle: 10 });
    assert.deepEqual(terrain.overview.detail(kChunk), { height: 5, angle: 10 });

    terrain.loadChunk(kChunk, { heights: buildHeights(3) });
    assert.deepEqual(terrain.overview.samples(kChunk), gridSamples(3));
  });

  test("interpolates across chunks; a corner on unknown ground takes the height at the cell's origin", () => {
    const terrain = new Terrain();
    assert.throws(() => terrain.addUnloadedChunk(kChunk, new Float32Array(3)), RangeError);
    const west = gridSamples((column, row) => column * 10 + row);
    terrain.addUnloadedChunk(new ChunkCoord(0, 0), west);
    terrain.addUnloadedChunk(kChunk, gridSamples((column) => 100 + column * 10));
    west.fill(999);

    assert.deepEqual(
      [[8, 8], [56, 0], [120, 0], [0, 56], [-1, 0]].map(([x, z]) => terrain.overview.interpolate(x, z)),
      [5.5, 65, 130, 3, undefined]
    );
  });
});
