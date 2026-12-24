// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { VoxelKeySet } from "#src/history/VoxelKeySet.ts";

// CONSTANTS
const kCell = {
  layerId: "a",
  position: { x: -3, y: 40, z: -7 }
};
const kOther = { ...kCell, layerId: "b" };

describe("VoxelKeySet", () => {
  it("holds each cell once, keyed by layer", () => {
    const keys = new VoxelKeySet([kCell, kCell, kOther]);

    assert.equal(keys.cellCount, 2);
    assert.deepEqual([...keys.cells()], [kCell, kOther]);
  });

  it("overlaps on a shared cell or on a whole layer, from either side", () => {
    const cell = new VoxelKeySet([kCell]);
    const layer = new VoxelKeySet([], ["a"]);
    const neighbour = { layerId: "a", position: { x: -3, y: 40, z: -6 } };

    for (const [left, right, expected] of [
      [cell, new VoxelKeySet([kOther, kCell]), true],
      [cell, new VoxelKeySet([kOther]), false],
      [cell, new VoxelKeySet([neighbour]), false],
      [layer, cell, true],
      [layer, new VoxelKeySet([], ["a"]), true],
      [layer, new VoxelKeySet([kOther], ["c"]), false]
    ] as const) {
      assert.equal(left.overlaps(right), expected);
      assert.equal(right.overlaps(left), expected);
    }
  });
});
