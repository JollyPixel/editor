// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChunkContents,
  ChunkCoord,
  ChunkGrid,
  HeightRange,
  HOLE_BYTES,
  HOLE_TILE_BYTES,
  SPLAT_TEXEL_COUNT,
  SplatTexels,
  TerrainChunk,
  TileCoord
} from "#src/index.ts";
import { HoleMask } from "#src/terrain/chunk/HoleMask.ts";
import {
  buildHeights,
  buildTerrain,
  chunkAt
} from "../helpers/terrain.ts";

// CONSTANTS
const kCoord = new ChunkCoord(2, -1);
const kContents = new ChunkContents(kCoord, {
  heights: buildHeights(4, 128),
  splat: SplatTexels.uniform(SPLAT_TEXEL_COUNT, 3),
  holes: new Uint8Array(ChunkGrid.at(2).holeBytes).fill(1)
});

function holeBits(
  quads: number,
  x: number,
  z: number
): Uint8Array {
  const bits = new Uint8Array(quads * quads / 8);
  const index = z * quads + x;
  bits[index >> 3] = 1 << (index & 7);

  return bits;
}

describe("HeightRange", () => {
  test("measures heights, and joins every known range", () => {
    const measured = HeightRange.measure([3, -2, 7, 0]);

    assert.deepEqual(measured, new HeightRange(-2, 7));
    assert.deepEqual(
      HeightRange.union([measured, null, undefined, new HeightRange(-6, 1)]),
      new HeightRange(-6, 7)
    );
    assert.equal(HeightRange.union([null, undefined]), null);
  });

  test("a range cannot start above its end, nor hold what is not a number", () => {
    assert.throws(() => new HeightRange(2, 1), RangeError);
    assert.throws(() => new HeightRange(NaN, 1), RangeError);
    assert.equal(new HeightRange(0, 1).holds(Float32Array.of(0, NaN)), false);
    assert.equal(new HeightRange(0, 1).holds(Float32Array.of(0, 1)), true);
  });

  test("its ends map to the first and last image values and back, flat ground to zeros", () => {
    const cases: [HeightRange, depth: 8 | 16, heights: number[], samples: number[]][] = [
      [new HeightRange(-100, 300), 16, [-100, 0, 300], [0, 16384, 65535]],
      [new HeightRange(7, 7), 16, [7, 7], [0, 0]],
      [new HeightRange(10, 20), 8, [10, 20], [0, 255]]
    ];
    for (const [range, depth, heights, samples] of cases) {
      if (depth === 16) {
        assert.deepEqual([...range.quantize(Float32Array.from(heights))], samples, `${range}`);
      }
      const image = { width: samples.length, height: 1, depth, samples: Uint16Array.from(samples) };
      const expanded = Array.from(range.expand(image), (height) => Math.round(height * 10) / 10);
      assert.deepEqual(expanded, heights, `${range}`);
    }
  });
});

describe("HoleMask", () => {
  test("refining splits each hole quad, coarsening keeps any opening", () => {
    const refined = new HoleMask(holeBits(64, 3, 5)).resample(2);
    const quads = [[6, 10], [7, 11], [8, 10], [5, 10]];

    assert.equal(refined.tier, 2);
    assert.deepEqual(quads.map(([x, z]) => refined.isHole(x, z)), [true, true, false, false]);
    assert.deepEqual(new HoleMask(holeBits(256, 13, 1)).resample(1).copy(), holeBits(64, 3, 0));
  });

  test("anyHole looks at every quad of the square it is given", () => {
    const holes = new HoleMask(holeBits(64, 5, 6));

    assert.deepEqual(
      [holes.anyHole(4, 4, 2), holes.anyHole(4, 5, 2), holes.anyHole(5, 6, 1)],
      [false, true, true]
    );
  });

  test("a written tile marks the quads under it and reads back", () => {
    const bits = new Uint8Array(HOLE_BYTES);
    const holes = new HoleMask(bits);
    bits.fill(255);
    holes.copy().fill(255);
    holes.writeTile(1, 2, holeBits(16, 9, 3));

    assert.deepEqual(holes.copy(), holeBits(64, 16 + 9, 32 + 3));
    assert.deepEqual(holes.tile(1, 2), holeBits(16, 9, 3));
    assert.deepEqual(holes.tile(2, 2), new Uint8Array(HOLE_TILE_BYTES));
    assert.equal(holes.empty, false);
  });

  test("masks and tiles of the wrong size are refused", () => {
    assert.throws(() => new HoleMask(new Uint8Array(HOLE_BYTES - 1)), RangeError);
    assert.throws(() => new HoleMask().load(new Uint8Array(1)), RangeError);
    assert.throws(() => new HoleMask().writeTile(0, 0, new Uint8Array(HOLE_TILE_BYTES + 1)), RangeError);
  });
});

describe("Terrain holes", () => {
  test("writing a hole tile returns the bits it replaced", () => {
    const terrain = buildTerrain([0, 0]);
    const tile = TileCoord.fromIndex(new ChunkCoord(0, 0), 5);
    const empty = new Uint8Array(HOLE_TILE_BYTES);

    assert.deepEqual(terrain.writeHoleTile(tile, holeBits(16, 0, 0)), empty);
    assert.deepEqual(terrain.writeHoleTile(tile, empty), holeBits(16, 0, 0));
    assert.equal(chunkAt(terrain).holes.empty, true);
  });

  test("a chunk whose holes loaded first keeps them when its heights load after", () => {
    const terrain = buildTerrain([0, 0]);
    const coord = new ChunkCoord(0, 0);
    terrain.loadHoles(coord, holeBits(64, 63, 63));
    terrain.loadChunk(coord, { heights: buildHeights(7) });

    assert.equal(chunkAt(terrain).holes.isHole(63, 63), true);
    assert.equal(terrain.sampleAt(10, 10), 7);
  });
});

describe("ChunkContents", () => {
  test("missing parts stand for flat ground on the first slot without holes", () => {
    const { grid, heights, splat, holes } = new ChunkContents(kCoord);

    assert.equal(grid.tier, 1);
    assert.deepEqual(heights, buildHeights(0));
    assert.equal(splat.dominantSlot(0), 0);
    assert.equal(holes, undefined);
    assert.deepEqual(ChunkContents.decode(kCoord, { tier: 4 })?.heights, buildHeights(0, 256));
  });

  test("reads back what it encoded, leaving an empty hole mask out", () => {
    const encoded = kContents.encode();
    const chunk = new TerrainChunk(new ChunkContents(kCoord, { holes: new Uint8Array(512) }));

    assert.deepEqual([encoded.x, encoded.z], [2, -1]);
    assert.deepEqual(ChunkContents.decode(kCoord, encoded), kContents);
    assert.deepEqual(new TerrainChunk(kContents).contents(), kContents);
    assert.equal("holes" in chunk.contents().encode(), false);
  });

  test("refuses heights, splat and holes that do not fit together", () => {
    const encoded = kContents.encode();
    const holes = new Uint8Array(ChunkGrid.at(1).holeBytes);

    assert.equal(ChunkContents.decode(kCoord, { ...encoded, heights: encoded.heights.slice(4) }), null);
    assert.equal(ChunkContents.decode(kCoord, { ...encoded, splat: encoded.splat.slice(1) }), null);
    assert.equal(ChunkContents.decode(kCoord, { ...encoded, holes }), null);
    assert.throws(() => new ChunkContents(kCoord, { heights: new Float32Array(3) }), RangeError);
    assert.throws(() => new ChunkContents(kCoord, { splat: SplatTexels.uniform(1) }), RangeError);
    assert.throws(() => new ChunkContents(kCoord, { heights: kContents.heights, holes }), RangeError);
  });
});
