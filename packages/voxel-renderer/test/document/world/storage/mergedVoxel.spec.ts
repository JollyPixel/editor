// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  mergedCell,
  packVoxel,
  VOXEL_ABSENT,
  type VoxelCell
} from "../../../../src/document/world/index.ts";

// CONSTANTS
const kStone = packVoxel(1, 0);
const kWood = packVoxel(2, 0);
const kEmpty: VoxelCell = {
  packed: VOXEL_ABSENT,
  partner: VOXEL_ABSENT
};

describe("mergedCell", () => {
  it("pairs the voxel with the one the cell holds, whatever the order", () => {
    const merged = {
      packed: kStone,
      partner: kWood
    };

    assert.deepEqual(
      mergedCell({ packed: kStone, partner: VOXEL_ABSENT }, kWood),
      merged
    );
    assert.deepEqual(
      mergedCell({ packed: kWood, partner: VOXEL_ABSENT }, kStone),
      merged
    );
  });

  it("writes the voxel alone over an empty, identical or merged cell", () => {
    const alone = {
      packed: kWood,
      partner: VOXEL_ABSENT
    };

    assert.deepEqual(mergedCell(kEmpty, kWood), alone);
    assert.deepEqual(mergedCell(alone, kWood), alone);
    assert.deepEqual(
      mergedCell({ packed: kStone, partner: packVoxel(3, 0) }, kWood),
      alone
    );
  });

  it("clears the cell when the voxel is absent", () => {
    assert.deepEqual(
      mergedCell({ packed: kStone, partner: VOXEL_ABSENT }, VOXEL_ABSENT),
      kEmpty
    );
  });
});
