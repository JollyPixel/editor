// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { TileCoord } from "#src/terrain/grid/TileCoord.ts";

describe("TileCoord", () => {
  test("localGrid counts in the tier's grid while area counts in samples", () => {
    const tile = new TileCoord(new ChunkCoord(0, 0), 3, 1, 2);

    assert.deepEqual(tile.localGrid, { x: 48, z: 16 });
    assert.deepEqual(tile.area, { x: 24, z: 8, size: 8 });
  });
});
