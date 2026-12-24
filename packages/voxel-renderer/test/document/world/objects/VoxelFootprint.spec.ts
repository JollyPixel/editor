// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { VoxelFootprint } from "../../../../src/document/world/index.ts";

describe("VoxelFootprint", () => {
  it("normalizes an extent to whole cells, at least one", () => {
    for (const [extent, cells] of [
      [7, 7],
      [2.6, 3],
      [2.4, 2],
      [0.1, 1],
      [0, 1],
      [-4, 1],
      [NaN, 1],
      [Infinity, 1]
    ]) {
      assert.equal(VoxelFootprint.normalizeExtent(extent), cells, `${extent}`);
    }
    assert.deepEqual(new VoxelFootprint(2.6, -3).toJSON(), { width: 3, height: 1 });
  });

  it("reads the extents an object stores, one cell when absent", () => {
    for (const [stored, width, height] of [
      [{}, 1, 1],
      [{ width: 4 }, 4, 1],
      [{ height: 3 }, 1, 3],
      [{ width: 2.6, height: 0.5 }, 3, 1]
    ] as const) {
      assert.deepEqual(VoxelFootprint.fromObject(stored).toJSON(), { width, height });
    }
  });

  it("is an immutable value", () => {
    assert.ok(Object.isFrozen(VoxelFootprint.Unit));
    assert.ok(VoxelFootprint.Unit.equals(new VoxelFootprint(0.5, 1)));
    assert.equal(VoxelFootprint.Unit.equals(new VoxelFootprint(2, 1)), false);
    assert.equal(VoxelFootprint.Unit.equals(new VoxelFootprint(1, 2)), false);
  });
});
