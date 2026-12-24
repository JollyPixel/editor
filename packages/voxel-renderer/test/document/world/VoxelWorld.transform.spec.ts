// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  voxelBlockId,
  voxelTransform,
  type VoxelLayer
} from "../../../src/document/world/index.ts";
import {
  VoxelTransform,
  type VoxelTransformOptions
} from "../../../src/document/geometry/index.ts";
import { worldHistory } from "../../helpers/history.ts";
import { makeVoxelEntry } from "../../helpers/voxelEntry.ts";
import { makeWorld, writeVoxel } from "../../helpers/world.ts";

// CONSTANTS
const kQuarterTurn = VoxelTransform.pack({ rotation: 1 });

function makeGround() {
  const { world, layers: [ground], commands } = makeWorld("Ground");
  world.placeLayer("Ground", { x: 10, y: 0, z: 0 });
  writeVoxel(world, "Ground", { x: 10, y: 0, z: 0 }, makeVoxelEntry(1));
  writeVoxel(world, "Ground", { x: 11, y: 0, z: 0 }, makeVoxelEntry(2, kQuarterTurn));
  writeVoxel(world, "Ground", { x: 10, y: 1, z: 2 }, makeVoxelEntry(3));
  commands.length = 0;

  return { world, ground, commands };
}

function scanCells(
  layer: VoxelLayer
): number[][] {
  return Array.from(layer.localVoxels(), ([x, y, z, packed]) => [
    ...layer.localToWorld({ x, y, z }).toArray(),
    voxelBlockId(packed),
    voxelTransform(packed)
  ]).sort((a, b) => a[3] - b[3]);
}

describe("VoxelWorld.transformLayer", () => {
  it("turns the voxels around the content center, wherever the origin sits", () => {
    for (const origin of [{ x: 10, y: 0, z: 0 }, { x: -500, y: 40, z: 300 }]) {
      const { world, ground } = makeGround();
      world.rebaseLayer("Ground", origin);
      world.transformLayer("Ground", { rotation: 1 });
      assert.deepEqual(scanCells(ground), [
        [10, 0, 1, 1, kQuarterTurn],
        [10, 0, 0, 2, VoxelTransform.pack({ rotation: 2 })],
        [12, 1, 1, 3, kQuarterTurn]
      ]);
      assert.deepEqual(ground.position, origin);
    }
  });

  it("mirrors the voxels in place, keeping their bounds", () => {
    const { world, ground } = makeGround();
    world.transformLayer("Ground", { flipX: true, flipY: true });
    assert.deepEqual(scanCells(ground), [
      [11, 1, 0, 1, VoxelTransform.pack({ flipX: true, flipY: true })],
      [10, 1, 0, 2, VoxelTransform.pack({ rotation: 1, flipX: true, flipY: true })],
      [11, 0, 2, 3, VoxelTransform.pack({ flipX: true, flipY: true })]
    ]);
  });

  it("comes back after a sequence that composes to the identity", () => {
    const sequences: VoxelTransformOptions[][] = [
      Array.from({ length: 4 }, () => {
        return { rotation: 1 };
      }),
      [{ rotation: 1 }, { rotation: 3 }],
      [{ rotation: 3 }, { rotation: 3 }, { rotation: 2 }],
      [{ rotation: 2 }, { rotation: 2 }],
      [{ flipX: true }, { flipX: true }],
      [{ flipY: true }, { flipY: true }],
      [{ rotation: 1, flipZ: true }, { rotation: 1, flipZ: true }],
      [{ rotation: 1 }, { flipX: true }, { rotation: 1 }, { flipX: true }]
    ];
    for (const [first, ...others] of sequences) {
      const { world, ground } = makeGround();
      const original = scanCells(ground);
      world.transformLayer("Ground", first);
      assert.notDeepEqual(scanCells(ground), original);
      others.forEach((transform) => world.transformLayer("Ground", transform));
      assert.deepEqual(scanCells(ground), original, JSON.stringify([first, ...others]));
    }
  });

  it("emits nothing for the identity, an empty layer or an unknown layer", () => {
    const { world, commands } = makeGround();
    world.addLayer("Empty");
    commands.length = 0;
    world.transformLayer("Ground", {});
    world.transformLayer("Empty", { rotation: 1 });
    world.transformLayer("NoSuch", { rotation: 1 });
    assert.deepEqual(commands, []);
  });

  it("is undone and redone as one history step", () => {
    const { world, ground } = makeGround();
    const history = worldHistory(world);
    const original = scanCells(ground);
    world.transformLayer("Ground", { rotation: 3, flipX: true });
    const transformed = scanCells(ground);
    assert.equal(history.undo(), true);
    assert.deepEqual(scanCells(ground), original);
    assert.equal(history.canUndo, false);
    assert.equal(history.redo(), true);
    assert.deepEqual(scanCells(ground), transformed);
  });
});
