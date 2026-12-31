// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CHUNK_CHANNELS,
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
import {
  chunkAt,
  buildTerrain
} from "../helpers/terrain.ts";

// CONSTANTS
const kTile = new TileCoord(new ChunkCoord(0, 0), 1, 1);
const kHeights = { tile: kTile, heights: new Float32Array(TILE_SAMPLE_COUNT).fill(3) };
const kSplat = { tile: kTile, splat: SplatTexels.uniform(SPLAT_TILE_TEXEL_COUNT, 4) };
const kHoles = { tile: kTile, holes: new Uint8Array(HOLE_TILE_BYTES).fill(0b101) };

describe("height codec", () => {
  test("round-trips Float32 heights bit for bit, little-endian", () => {
    const heights = Float32Array.of(1, HEIGHT_RANGE.min, HEIGHT_RANGE.max, -0.1, 1234.5678);
    const bytes = encodeHeightBytes(heights);

    assert.deepEqual([...bytes.subarray(0, 4)], [0x00, 0x00, 0x80, 0x3f]);
    assert.deepEqual(decodeHeightBytes(bytes, 5), heights);
    assert.deepEqual(decodeHeightBytes(bytes.subarray(4), 4), heights.slice(1));
  });

  test("refuses a payload of the wrong size or out of range", () => {
    assert.equal(decodeHeightBytes(encodeHeightBytes(Float32Array.of(1, 2)), 3), null);
    assert.equal(decodeHeightBytes(encodeHeightBytes(Float32Array.of(HEIGHT_RANGE.max * 2)), 1), null);
  });
});

describe("terrain channels", () => {
  test("a written tile reads back the same, and survives its encoding", () => {
    const { heights, splat, holes } = TERRAIN_CHANNELS;
    const terrain = buildTerrain([0, 0]);
    const chunk = chunkAt(terrain);
    assert.equal(holes.encodeChunk(chunk), null);
    heights.write(terrain, kHeights);
    splat.write(terrain, kSplat);
    holes.write(terrain, kHoles);

    assert.deepEqual(heights.read(chunk, kTile), kHeights);
    assert.deepEqual(splat.read(chunk, kTile), kSplat);
    assert.deepEqual(holes.read(chunk, kTile), kHoles);
    assert.deepEqual(heights.decodeTile(kTile, heights.encodeTile(kHeights)), kHeights);
    assert.deepEqual(splat.decodeTile(kTile, splat.encodeTile(kSplat)), kSplat);
    assert.deepEqual(holes.decodeTile(kTile, holes.encodeTile(kHoles)), kHoles);
  });

  test("outside the loaded chunks, only a splat tile reaches the overview", () => {
    const terrain = new Terrain();
    terrain.addUnloadedChunk(kTile.chunk, new Float32Array(OVERVIEW_SAMPLE_COUNT));
    TERRAIN_CHANNELS.heights.write(terrain, kHeights);
    TERRAIN_CHANNELS.holes.write(terrain, kHoles);
    TERRAIN_CHANNELS.splat.write(terrain, kSplat);

    assert.equal(terrain.overview.samples(kTile.chunk)?.[5], 0);
    assert.equal(terrain.overview.materials(kTile.chunk)?.[5], 4);
  });

  test("damaged bytes decode to nothing", () => {
    for (const name of CHUNK_CHANNELS) {
      assert.equal(TERRAIN_CHANNELS[name].decodeChunk(new Uint8Array(3)), null, name);
      assert.equal(TERRAIN_CHANNELS[name].decodeTile(kTile, new Uint8Array(3)), null, name);
    }
  });

  test("only the splat map keeps one tile size at every tier, and shows in the overview", () => {
    const channels = CHUNK_CHANNELS.map((name) => TERRAIN_CHANNELS[name]);

    assert.deepEqual(channels.map(({ name, inOverview, tileTier }) => [name, inOverview, tileTier(4)]), [
      ["heights", false, 4],
      ["splat", true, 1],
      ["holes", false, 4]
    ]);
  });
});
