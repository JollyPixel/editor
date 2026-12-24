// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  MAX_BLOCK_ID,
  mergedCell,
  packVoxel,
  unpackVoxel,
  VOXEL_ABSENT
} from "../../../../src/document/world/index.ts";
import { VOXEL_TRANSFORM_MASK } from "../../../../src/document/geometry/index.ts";
import { AIR_BLOCK_ID } from "../../../../src/document/blocks/index.ts";

describe("packVoxel", () => {
  it("round-trips a block id and transform as a positive integer", () => {
    for (const blockId of [1, 8, 255, MAX_BLOCK_ID]) {
      for (let transform = 0; transform <= VOXEL_TRANSFORM_MASK; transform++) {
        const packed = packVoxel(blockId, transform);
        assert.ok(packed > VOXEL_ABSENT && packed < 2 ** 31);
        assert.deepEqual(unpackVoxel(packed), { blockId, transform });
      }
    }
    assert.equal(unpackVoxel(packVoxel(1, 0xFF)).blockId, 1);
    assert.equal(VOXEL_ABSENT, -1);
  });

  it("refuses air and an out-of-range block id", () => {
    assert.throws(() => packVoxel(AIR_BLOCK_ID, 0), /reserved for air/);
    assert.throws(() => packVoxel(MAX_BLOCK_ID + 1, 0), RangeError);
    assert.throws(() => packVoxel(-1, 0), RangeError);
  });
});

describe("mergedCell", () => {
  it("pairs two single voxels in one order, and writes any other alone", () => {
    const [stone, wood, glass] = [1, 2, 3].map((id) => packVoxel(id, 0));
    const cases: [name: string, held: number[], packed: number, cell: number[]][] = [
      ["wood over stone", [stone, VOXEL_ABSENT], wood, [stone, wood]],
      ["stone over wood", [wood, VOXEL_ABSENT], stone, [stone, wood]],
      ["over nothing", [VOXEL_ABSENT, VOXEL_ABSENT], wood, [wood, VOXEL_ABSENT]],
      ["over itself", [wood, VOXEL_ABSENT], wood, [wood, VOXEL_ABSENT]],
      ["over a merged cell", [stone, glass], wood, [wood, VOXEL_ABSENT]],
      ["a removal", [stone, VOXEL_ABSENT], VOXEL_ABSENT, [VOXEL_ABSENT, VOXEL_ABSENT]]
    ];
    for (const [name, [packed, partner], written, expected] of cases) {
      const cell = mergedCell({ packed, partner }, written);
      assert.deepEqual([cell.packed, cell.partner], expected, name);
    }
  });
});
