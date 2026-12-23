// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { chunkOverview } from "#src/terrain/OverviewMap.ts";
import {
  OVERVIEW_SAMPLE_COUNT,
  OVERVIEW_SAMPLES,
  OVERVIEW_SPACING
} from "#src/terrain/grid/overviewGrid.ts";
import {
  TILE_SAMPLE_COUNT,
  TileCoord
} from "#src/terrain/grid/TileCoord.ts";

// CONSTANTS
const kChunk = new ChunkCoord(1, 0);

function rampHeights(): Float32Array {
  const heights = new Float32Array(CHUNK_SAMPLE_COUNT);
  for (let localZ = 0; localZ < CHUNK_SAMPLES; localZ++) {
    for (let localX = 0; localX < CHUNK_SAMPLES; localX++) {
      heights[localZ * CHUNK_SAMPLES + localX] = localX + localZ * 50;
    }
  }

  return heights;
}

function spikeHeights(
  x: number,
  z: number,
  height: number
): Float32Array {
  const heights = new Float32Array(CHUNK_SAMPLE_COUNT);
  heights[z * CHUNK_SAMPLES + x] = height;

  return heights;
}

function gridSamples(
  value: (column: number, row: number) => number
): Float32Array {
  const samples = new Float32Array(OVERVIEW_SAMPLE_COUNT);
  for (let row = 0; row < OVERVIEW_SAMPLES; row++) {
    for (let column = 0; column < OVERVIEW_SAMPLES; column++) {
      samples[row * OVERVIEW_SAMPLES + column] = value(column, row);
    }
  }

  return samples;
}

describe("OverviewMap", () => {
  test("holds a straight slope's heights at the 16 m grid points", () => {
    const terrain = new Terrain();
    terrain.addChunk(kChunk, { heights: rampHeights() });

    assert.deepEqual(
      terrain.overview.samples(kChunk),
      gridSamples((column, row) => (column + row * 50) * OVERVIEW_SPACING)
    );
    assert.equal(terrain.overview.heightAt(CHUNK_SAMPLES + OVERVIEW_SPACING, 0), OVERVIEW_SPACING);
    assert.equal(terrain.overview.heightAt(CHUNK_SAMPLES + OVERVIEW_SPACING - 1, 0), undefined);
    assert.equal(terrain.overview.heightAt(0, 0), undefined);
  });

  test("samples the heights at its grid points, so a spike between them leaves it flat", () => {
    const terrain = new Terrain();
    terrain.addChunk(kChunk, { heights: spikeHeights(21, 13, 40) });

    assert.deepEqual(terrain.overview.samples(kChunk), gridSamples(() => 0));
  });

  test("measures how far its heights stray from the overview: not on a slope, much on a spike", () => {
    const terrain = new Terrain();
    terrain.addChunk(kChunk, { heights: rampHeights() });
    const slope = terrain.overview.detail(kChunk);
    terrain.addChunk(new ChunkCoord(3, 0), { heights: spikeHeights(21, 13, 40) });
    const spike = terrain.overview.detail(new ChunkCoord(3, 0));

    assert.ok(slope && spike);
    assert.ok(slope.height < 1e-3 && slope.angle < 1e-3);
    assert.ok(spike.height > 30);
    assert.ok(spike.angle > 45);
  });

  test("lists each known chunk with copies of its samples and materials", () => {
    const terrain = new Terrain();
    terrain.addChunk(kChunk, { heights: rampHeights() });
    const expected = terrain.overview.samples(kChunk);

    const [entry, ...rest] = terrain.overview.entries();
    assert.equal(rest.length, 0);
    assert.ok(entry);
    assert.equal(entry.coord.key, kChunk.key);
    assert.deepEqual(entry.samples, expected);
    assert.deepEqual(entry.materials, terrain.overview.materials(kChunk));

    entry.samples.fill(9);
    assert.deepEqual(terrain.overview.samples(kChunk), expected);
  });

  test("follows any tile write in its chunk, and the removal of its chunk", () => {
    const terrain = new Terrain();
    terrain.addChunk(kChunk, { heights: new Float32Array(CHUNK_SAMPLE_COUNT) });

    const spike = new Float32Array(TILE_SAMPLE_COUNT);
    spike[0] = 25;
    terrain.writeTile(new TileCoord(kChunk, 1, 1), spike);
    assert.equal(Math.max(...(terrain.overview.samples(kChunk) ?? [])), 25);
    assert.ok((terrain.overview.detail(kChunk)?.height ?? 0) > 20);

    terrain.removeChunk(kChunk);
    assert.equal(terrain.overview.samples(kChunk), undefined);
    assert.equal(terrain.overview.size, 0);
  });

  test("measures a loaded chunk from its latest heights, an unloaded one from its heights at unload", () => {
    const terrain = new Terrain();
    const chunk = terrain.addChunk(kChunk, { heights: new Float32Array(CHUNK_SAMPLE_COUNT) });
    const spike = new Float32Array(TILE_SAMPLE_COUNT);
    spike[17] = 30;
    terrain.writeTile(new TileCoord(kChunk, 0, 2), spike);
    spike[17] = -12;
    terrain.writeTile(new TileCoord(kChunk, 3, 1), spike);

    assert.deepEqual(terrain.overview.detail(kChunk), chunkOverview(chunk).detail);
    const [entry] = terrain.overview.entries();
    assert.deepEqual(entry?.detail, chunkOverview(chunk).detail);

    spike[17] = 55;
    terrain.writeTile(new TileCoord(kChunk, 2, 2), spike);
    const atUnload = chunkOverview(chunk).detail;
    terrain.unloadChunk(kChunk);
    chunk.writeTile(1, 1, new Float32Array(TILE_SAMPLE_COUNT).fill(90));
    assert.deepEqual(terrain.overview.detail(kChunk), atUnload);
  });

  test("an unloaded chunk keeps its samples and measure until samples written whole replace them", () => {
    const terrain = new Terrain();
    terrain.addChunk(kChunk, { heights: spikeHeights(21, 13, 40) });
    const measured = terrain.overview.detail(kChunk);
    assert.throws(() => terrain.writeOverview(kChunk, gridSamples(() => 0)));
    terrain.unloadChunk(kChunk);

    assert.equal(terrain.has(kChunk), false);
    assert.equal(terrain.knows(kChunk), true);
    assert.deepEqual(terrain.overview.detail(kChunk), measured);
    const written = gridSamples((column, row) => column + row);
    assert.equal(terrain.writeOverview(kChunk, written), true);
    assert.equal(terrain.writeOverview(kChunk, new Float32Array(3)), false);
    assert.deepEqual(terrain.overview.samples(kChunk), written);
    assert.equal(terrain.overview.detail(kChunk), undefined);
    terrain.writeOverview(kChunk, written, { height: 5, angle: 10 });
    assert.deepEqual(terrain.overview.detail(kChunk), { height: 5, angle: 10 });

    terrain.loadChunk(kChunk, { heights: new Float32Array(CHUNK_SAMPLE_COUNT).fill(3) });
    assert.deepEqual(terrain.overview.samples(kChunk), gridSamples(() => 3));
  });

  test("interpolates across chunks; a corner on unknown ground takes the height at the cell's origin", () => {
    const terrain = new Terrain();
    terrain.addUnloadedChunk(new ChunkCoord(0, 0), gridSamples((column) => column * 10));
    terrain.addUnloadedChunk(new ChunkCoord(1, 0), gridSamples((column) => 100 + column * 10));

    assert.equal(terrain.overview.interpolate(8, 8), 5);
    assert.equal(terrain.overview.interpolate(56, 0), 65);
    assert.equal(terrain.overview.interpolate(CHUNK_SAMPLES * 2 - 8, 0), 130);
    assert.equal(terrain.overview.interpolate(-1, 0), undefined);
  });
});
