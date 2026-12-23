// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  VoxelWorld,
  voxelPatchCellCount
} from "../../../src/document/world/index.ts";

function makeWorld() {
  const world = new VoxelWorld(4);
  const ground = world.addLayer("Ground");
  const top = world.addLayer("Top");
  world.placeVoxelBulk("Ground", [1, 1, 1, 1, 2, 2].map((blockId, x) => {
    return { position: { x, y: 0, z: 0 }, blockId };
  }));
  world.placeVoxel("Top", { position: { x: 0, y: 0, z: 0 }, blockId: 2 });
  world.placeLayer("Top", { x: 10, y: 2, z: 0 });

  return { world, ground, top };
}

function xOfBlock2(
  layer: ReturnType<typeof makeWorld>["ground"]
): number[] {
  return Array.from(layer.positionsUsingBlocks(new Set([2])), ({ x }) => x).sort((a, b) => a - b);
}

describe("block counts", () => {
  it("follow writes, overwrites and removals across chunks and layers", () => {
    const { world, ground } = makeWorld();
    assert.deepEqual([ground.chunkCount, ground.voxelCount, world.voxelCount], [2, 6, 7]);
    assert.deepEqual(new Map(world.countBlocks()), new Map([[1, 4], [2, 3]]));
    assert.deepEqual([ground.countBlock(2), world.countBlock(2), world.countBlock(9)], [2, 3, 0]);
    world.placeVoxel("Ground", { position: { x: 0, y: 0, z: 0 }, blockId: 2 });
    assert.deepEqual([world.countBlock(1), world.countBlock(2), world.voxelCount], [3, 4, 7]);
    world.removeVoxelBulk("Ground", [4, 5].map((x) => {
      return { position: { x, y: 0, z: 0 } };
    }));
    assert.deepEqual([ground.chunkCount, world.countBlock(2), world.voxelCount], [1, 2, 5]);
    world.removeLayer("Top");
    assert.deepEqual([world.countBlock(2), world.voxelCount], [1, 4]);
  });

  it("survive a layer rebase, clone and merge", () => {
    const { world, ground } = makeWorld();
    world.rebaseLayer("Ground", { x: 3, y: 1, z: 0 });
    assert.equal(ground.countBlock(1), 4);
    world.cloneLayer("Ground", { name: "Copy" });
    assert.equal(world.countBlock(1), 8);
    world.mergeLayer("Top", "Copy");
    assert.equal(world.findLayer("Copy")?.countBlock(2), 3);
    assert.equal(world.voxelCount, 13);
  });

  it("drop to zero for removed blocks, in every layer", () => {
    const { world, ground, top } = makeWorld();
    assert.deepEqual([...top.positionsUsingBlocks(new Set([2]))], [{ x: 10, y: 2, z: 0 }]);
    assert.deepEqual(xOfBlock2(ground), [4, 5]);
    const removed: number[] = [];
    world.on("command", (command) => {
      if (command.action === "voxels-patched") {
        removed.push(voxelPatchCellCount(command.metadata));
      }
    });
    assert.equal(world.removeBlocks([2, 9]), 3);
    assert.deepEqual(removed, [1, 2]);
    assert.deepEqual([world.countBlock(2), world.countBlock(1)], [0, 4]);
    assert.deepEqual([xOfBlock2(ground), xOfBlock2(top)], [[], []]);
  });
});
