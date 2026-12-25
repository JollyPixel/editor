// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  VoxelDocument,
  type BlockRegistry
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { BlockSelection } from "../../src/state/BlockSelection.ts";
import { createBlock } from "../helpers/blockSources.ts";

function createBlocks(
  ...ids: number[]
): BlockRegistry {
  return new VoxelDocument({
    blocks: ids.map((id) => createBlock({ id }))
  }).blocks;
}

describe("BlockSelection", () => {
  test("starts empty and emits once per actual change", () => {
    const block = new BlockSelection();
    const changes: Array<number | null> = [];
    block.subscribe("change", (id) => changes.push(id));
    assert.equal(block.id, null);

    block.id = 4;
    block.id = 4;
    block.id = null;

    assert.deepEqual(changes, [4, null]);
  });

  test("resolves the selected block only while it is registered", () => {
    const blocks = createBlocks(3);
    const block = new BlockSelection();
    assert.equal(block.resolve(blocks), undefined);

    block.id = 3;
    assert.equal(block.resolve(blocks)?.id, 3);

    blocks.unregister(3);
    assert.equal(block.resolve(blocks), undefined);
  });

  test("reconciles with the registry, falling back to its first block", () => {
    const block = new BlockSelection();
    const changes: Array<number | null> = [];
    block.subscribe("change", (id) => changes.push(id));

    for (const [ids, expected] of [
      [[], null],
      [[3, 9], 3],
      [[7, 3], 3],
      [[7, 9], 7],
      [[], null]
    ] as const) {
      block.reconcile(createBlocks(...ids));
      assert.equal(block.id, expected, `${ids}`);
    }
    assert.deepEqual(changes, [3, 7, null]);
  });
});
