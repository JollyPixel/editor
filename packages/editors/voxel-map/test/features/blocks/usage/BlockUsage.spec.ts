// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { BlockUsage } from "../../../../src/features/blocks/usage/BlockUsage.ts";
import { BlocksetUsage } from "../../../../src/features/blocksets/BlocksetUsage.ts";

function blockUsage(
  ...voxels: number[]
): BlockUsage {
  return new BlockUsage({
    blockId: 1,
    voxels: voxels.reduce((total, count) => total + count, 0),
    layers: voxels.map((count, index) => {
      return {
        layerName: `Layer ${index}`,
        voxels: count
      };
    })
  });
}

describe("BlockUsage", () => {
  it("words the usage of a block and what removing it does", () => {
    const unused = blockUsage();
    const once = blockUsage(1);
    const placed = blockUsage(1000, 200);

    assert.deepEqual(
      [unused, once, placed].map((usage) => usage.unused),
      [true, false, false]
    );
    assert.equal(unused.summary, "Not placed in the map");
    assert.equal(placed.summary, "1,200 voxels in 2 layers");
    assert.equal(unused.deletePrompt("Stone"), "Delete \"Stone\"? No voxel uses this block.");
    assert.equal(
      once.removalMessage,
      "Used by 1 voxel in 1 layer. Those voxels stay in the map but are no longer drawn."
    );
    assert.equal(
      placed.clearPrompt("Stone"),
      "Remove 1,200 voxels of \"Stone\" from 2 layers? The block stays in the library."
    );
  });

  it("describes orphan voxels", () => {
    assert.equal(
      BlockUsage.orphanMessage(3, [7, 9]),
      "3 voxels of deleted blocks (#7, #9) cannot be drawn. " +
      "Remove them from every layer?"
    );
  });
});

describe("BlocksetUsage", () => {
  it("words the usage of a blockset and what removing it does", () => {
    for (const [blocks, voxels, unused, message] of [
      [[], 0, true, "No block uses this blockset."],
      [
        [1],
        0,
        false,
        "1 block (none placed in the map) comes from this blockset and leaves the map with it."
      ],
      [
        [1, 2],
        2048,
        false,
        "2 blocks (2,048 voxels in the map) come from this blockset and leave the map with it."
      ]
    ] as const) {
      const usage = new BlocksetUsage({
        blocksetId: "a",
        blocks: [...blocks],
        voxels
      });

      assert.equal(usage.unused, unused, message);
      assert.equal(usage.removalMessage, message);
    }

    assert.equal(
      new BlocksetUsage({ blocksetId: "a", blocks: [1], voxels: 1200 }).summary,
      "Used by 1 block, 1,200 voxels in the map."
    );
  });
});
