// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import {
  HOLE_BYTES,
  HOLE_TILE_BYTES,
  HoleMask
} from "#src/terrain/chunk/HoleMask.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { TileCoord } from "#src/terrain/grid/TileCoord.ts";

function tileWithHole(
  quadX: number,
  quadZ: number
): Uint8Array {
  const bits = new Uint8Array(HOLE_TILE_BYTES);
  const index = quadZ * 16 + quadX;
  bits[index >> 3] = 1 << (index & 7);

  return bits;
}

function holeBits(
  quads: number,
  holes: readonly (readonly [number, number])[]
): Uint8Array {
  const bits = new Uint8Array(quads * quads / 8);
  for (const [x, z] of holes) {
    const index = z * quads + x;
    bits[index >> 3] |= 1 << (index & 7);
  }

  return bits;
}

describe("HoleMask", () => {
  test("refining splits each hole quad, coarsening keeps any opening", () => {
    const holes = new HoleMask(holeBits(CHUNK_SAMPLES, [[3, 5]]));
    const refined = holes.resample(2);
    const fine = new HoleMask(holeBits(CHUNK_SAMPLES * 4, [[13, 1]]));

    assert.equal(refined.tier, 2);
    assert.deepEqual(
      [refined.isHole(6, 10), refined.isHole(7, 11), refined.isHole(8, 10), refined.isHole(5, 10)],
      [true, true, false, false]
    );
    assert.deepEqual(fine.resample(1).copy(), holeBits(CHUNK_SAMPLES, [[3, 0]]));
  });

  test("anyHole looks at every quad of the square it is given", () => {
    const holes = new HoleMask(holeBits(CHUNK_SAMPLES, [[5, 6]]));

    assert.equal(holes.anyHole(4, 4, 2), false);
    assert.equal(holes.anyHole(4, 5, 2), true);
    assert.equal(holes.anyHole(5, 6, 1), true);
  });

  test("a written tile marks the quads under it and reads back", () => {
    const holes = new HoleMask();
    holes.writeTile(1, 2, tileWithHole(9, 3));

    assert.equal(holes.isHole(16 + 9, 32 + 3), true);
    assert.equal(holes.isHole(16 + 8, 32 + 3), false);
    assert.equal(holes.isHole(9, 3), false);
    assert.deepEqual(holes.tile(1, 2), tileWithHole(9, 3));
    assert.deepEqual(holes.tile(2, 2), new Uint8Array(HOLE_TILE_BYTES));
    assert.equal(holes.empty, false);
  });

  test("masks and tiles of the wrong size are refused", () => {
    assert.throws(() => new HoleMask(new Uint8Array(HOLE_BYTES - 1)), RangeError);
    assert.throws(() => new HoleMask().writeTile(0, 0, new Uint8Array(HOLE_TILE_BYTES + 1)), RangeError);
  });
});

describe("Terrain holes", () => {
  test("writing a hole tile returns the bits it replaced", () => {
    const terrain = new Terrain();
    const tile = TileCoord.fromIndex(new ChunkCoord(0, 0), 5);
    terrain.addChunk(tile.chunk);

    const previous = terrain.writeHoleTile(tile, tileWithHole(0, 0));

    assert.deepEqual(previous, new Uint8Array(HOLE_TILE_BYTES));
    assert.deepEqual(terrain.writeHoleTile(tile, new Uint8Array(HOLE_TILE_BYTES)), tileWithHole(0, 0));
    const chunk = terrain.chunk(tile.chunk);
    assert.ok(chunk);
    assert.equal(chunk.holes.empty, true);
  });

  test("a chunk whose holes loaded first keeps them when its heights load after", () => {
    const terrain = new Terrain();
    const coord = new ChunkCoord(0, 0);
    terrain.addChunk(coord);
    const holes = new Uint8Array(HOLE_BYTES);
    holes[HOLE_BYTES - 1] = 0x80;
    terrain.loadHoles(coord, holes);

    terrain.loadChunk(coord, { heights: new Float32Array(64 * 64).fill(7) });

    const chunk = terrain.chunk(coord);
    assert.ok(chunk);
    assert.equal(chunk.holes.isHole(63, 63), true);
    assert.equal(terrain.sampleAt(10, 10), 7);
  });
});
