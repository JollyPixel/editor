// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CHUNK_CHANNELS,
  CHUNK_SAMPLE_COUNT,
  ChunkCoord,
  decodeHeightBytes,
  encodeHeightBytes,
  HEIGHT_RANGE,
  HOLE_TILE_BYTES,
  OVERVIEW_SAMPLE_COUNT,
  SPLAT_TILE_TEXEL_COUNT,
  SplatTexels,
  Terrain,
  TERRAIN_CHANNELS,
  TILE_SAMPLE_COUNT,
  TileCoord
} from "#src/index.ts";

// CONSTANTS
const kChunk = new ChunkCoord(0, 0);
const kTile = new TileCoord(kChunk, 1, 1);

describe("height codec", () => {
  test("round-trips Float32 heights bit for bit", () => {
    const heights = new Float32Array(CHUNK_SAMPLE_COUNT);
    heights[0] = HEIGHT_RANGE.min;
    heights[1] = HEIGHT_RANGE.max;
    heights[2] = -0.1;
    heights[CHUNK_SAMPLE_COUNT - 1] = 1234.5678;

    assert.deepEqual(decodeHeightBytes(encodeHeightBytes(heights), CHUNK_SAMPLE_COUNT), heights);
  });

  test("stores heights little-endian", () => {
    const heights = new Float32Array(CHUNK_SAMPLE_COUNT);
    heights[0] = 1;
    const bytes = encodeHeightBytes(heights);

    assert.deepEqual([...bytes.subarray(0, 4)], [0x00, 0x00, 0x80, 0x3f]);
  });

  test("refuses a payload of the wrong size or out of range", () => {
    const outOfRange = new Float32Array(CHUNK_SAMPLE_COUNT);
    outOfRange[7] = HEIGHT_RANGE.max * 2;

    assert.equal(decodeHeightBytes(encodeHeightBytes(new Float32Array(16)), CHUNK_SAMPLE_COUNT), null);
    assert.equal(decodeHeightBytes(encodeHeightBytes(outOfRange), CHUNK_SAMPLE_COUNT), null);
  });
});

describe("terrain channels", () => {
  test("a written tile reads back the same, and survives its encoding", () => {
    const { heights, splat, holes } = TERRAIN_CHANNELS;
    const terrain = new Terrain();
    terrain.addChunk(kChunk);
    const chunk = terrain.chunk(kChunk);
    assert.ok(chunk);
    const patches = {
      heights: { tile: kTile, heights: new Float32Array(TILE_SAMPLE_COUNT).fill(3) },
      splat: { tile: kTile, splat: SplatTexels.uniform(SPLAT_TILE_TEXEL_COUNT, 4) },
      holes: { tile: kTile, holes: new Uint8Array(HOLE_TILE_BYTES).fill(0b101) }
    };
    heights.write(terrain, patches.heights);
    splat.write(terrain, patches.splat);
    holes.write(terrain, patches.holes);

    assert.deepEqual(heights.read(chunk, kTile), patches.heights);
    assert.deepEqual(splat.read(chunk, kTile), patches.splat);
    assert.deepEqual(holes.read(chunk, kTile), patches.holes);
    assert.deepEqual(heights.decodeTile(kTile, heights.encodeTile(patches.heights)), patches.heights);
    assert.deepEqual(splat.decodeTile(kTile, splat.encodeTile(patches.splat)), patches.splat);
    assert.deepEqual(holes.decodeTile(kTile, holes.encodeTile(patches.holes)), patches.holes);
  });

  test("a height tile outside the loaded chunks leaves the overview to its own patches", () => {
    const terrain = new Terrain();
    terrain.addUnloadedChunk(kChunk, new Float32Array(OVERVIEW_SAMPLE_COUNT));
    TERRAIN_CHANNELS.heights.write(terrain, {
      tile: new TileCoord(kChunk, 0, 0),
      heights: new Float32Array(TILE_SAMPLE_COUNT).fill(6)
    });

    assert.equal(terrain.overview.samples(kChunk)?.[0], 0);
  });

  test("damaged bytes decode to nothing", () => {
    for (const name of CHUNK_CHANNELS) {
      assert.equal(TERRAIN_CHANNELS[name].decodeChunk(new Uint8Array(3)), null);
      assert.equal(TERRAIN_CHANNELS[name].decodeTile(kTile, new Uint8Array(3)), null);
    }
  });

  test("only the splat map keeps one tile size at every tier", () => {
    assert.deepEqual(
      CHUNK_CHANNELS.map((name) => [name, TERRAIN_CHANNELS[name].tileTier(4)]),
      [["heights", 4], ["splat", 1], ["holes", 4]]
    );
  });
});
