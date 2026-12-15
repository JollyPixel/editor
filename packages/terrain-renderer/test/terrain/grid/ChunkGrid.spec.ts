// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ChunkGrid } from "#src/terrain/grid/ChunkGrid.ts";

describe("ChunkGrid", () => {
  test("each tier doubles the resolution of the one before it", () => {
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
  });

  test("a payload's size tells its grid, or that it fits none", () => {
    for (const grid of ChunkGrid.all()) {
      assert.equal(ChunkGrid.fromSampleCount(grid.sampleCount), grid);
      assert.equal(ChunkGrid.fromHoleBytes(grid.holeBytes), grid);
    }
    assert.equal(ChunkGrid.fromSampleCount(3), null);
    assert.equal(ChunkGrid.fromHoleBytes(0), null);
  });
});
