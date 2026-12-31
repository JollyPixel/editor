// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChunkCoord,
  ChunkGrid,
  ChunkRect,
  TileCoord
} from "#src/index.ts";
import { quadDiagonal } from "#src/terrain/grid/quadDiagonal.ts";

function keys(
  coords: Iterable<ChunkCoord>
): string[] {
  return Array.from(coords, ({ key }) => key);
}

describe("ChunkCoord", () => {
  test("the origin sample is the chunk's corner in world samples, in one frozen object", () => {
    const coord = new ChunkCoord(-2, 3);

    assert.deepEqual({ ...coord.originSample }, { x: -128, z: 192 });
    assert.equal(coord.originSample, coord.originSample);
    assert.ok(Object.isFrozen(coord.originSample));
  });

  test("rings hold the chunks at one square distance, and the centre alone at 0", () => {
    const centre = new ChunkCoord(2, -1);

    assert.deepEqual(keys(centre.ring(0)), ["2,-1"]);
    assert.deepEqual(keys(centre.ring(1)), ["1,-2", "2,-2", "3,-2", "1,-1", "3,-1", "1,0", "2,0", "3,0"]);
  });

  test("a chunk reaches those inside a circle around it, its edge included", () => {
    const centre = new ChunkCoord(0, 0);

    assert.equal(centre.reaches(new ChunkCoord(3, 4), 5), true);
    assert.equal(centre.reaches(new ChunkCoord(4, 4), 5), false);
  });

  test("chunks and tiles refuse coordinates off their grid", () => {
    const chunk = new ChunkCoord(0, 0);

    assert.throws(() => new ChunkCoord(0.5, 0), RangeError);
    assert.throws(() => new ChunkCoord(0, NaN), RangeError);
    for (const [x, z] of [[4, 0], [0, 4], [-1, 0], [0, 0.5]]) {
      assert.throws(() => new TileCoord(chunk, x, z), RangeError, `${x},${z}`);
    }
  });
});

describe("ChunkRect", () => {
  test("spans the chunks it is built around and lists them row by row", () => {
    const rect = ChunkRect.around([new ChunkCoord(1, 4), new ChunkCoord(-1, 3)]);

    assert.deepEqual({ ...rect }, { x: -1, z: 3, columns: 3, rows: 2 });
    assert.deepEqual(keys(rect.coords()), ["-1,3", "0,3", "1,3", "-1,4", "0,4", "1,4"]);
    assert.equal(rect.centre.key, "0,3");
    assert.deepEqual(rect.offsetTo(new ChunkCoord(1, 4), 64), { x: 128, z: 64 });
  });
});

describe("ChunkGrid", () => {
  test("each tier doubles the resolution of the one before it, and a payload's size tells its tier", () => {
    assert.deepEqual(
      ChunkGrid.all().map(({ tier, resolution, tilesPerSide, tileCount, holeBytes }) => [
        tier,
        resolution,
        tilesPerSide,
        tileCount,
        holeBytes
      ]),
      [
        [1, 64, 4, 16, 512],
        [2, 128, 8, 64, 2048],
        [4, 256, 16, 256, 8192]
      ]
    );
    for (const grid of ChunkGrid.all()) {
      assert.equal(ChunkGrid.fromSampleCount(grid.resolution ** 2), grid);
      assert.equal(ChunkGrid.fromHoleBytes(grid.holeBytes), grid);
    }
    assert.deepEqual([ChunkGrid.fromSampleCount(3), ChunkGrid.fromHoleBytes(0)], [null, null]);
  });
});

describe("TileCoord", () => {
  test("localGrid counts in the tier's grid while area counts in samples", () => {
    const tile = new TileCoord(new ChunkCoord(0, 0), 3, 1, 2);

    assert.deepEqual(tile.localGrid, { x: 48, z: 16 });
    assert.deepEqual(tile.area, { x: 24, z: 8, size: 8 });
  });

  test("the tile containing a sample counts from the chunk's corner", () => {
    const tile = TileCoord.containing(-1, 80);

    assert.deepEqual([tile.chunk.key, tile.x, tile.z, tile.key], ["-1,1", 3, 1, "-1,1:7"]);
    assert.deepEqual(TileCoord.fromIndex(tile.chunk, tile.index), tile);
  });
});

describe("quadDiagonal", () => {
  test("alternates from one quad to the next on both axes", () => {
    for (const [x, z] of [[-3, -2], [-1, 0], [0, 0], [4, 1]]) {
      assert.notEqual(quadDiagonal(x, z), quadDiagonal(x + 1, z));
      assert.notEqual(quadDiagonal(x, z), quadDiagonal(x, z + 1));
    }
  });
});
