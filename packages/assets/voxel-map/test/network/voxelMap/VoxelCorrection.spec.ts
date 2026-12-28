// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BlocksetList,
  VoxelWorld
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { correctVoxelCommand } from "#src/network/voxelMap/VoxelCorrection.ts";
import { mapCommand, patchCommand } from "../../helpers/commands.ts";

function state() {
  const world = new VoxelWorld(16);
  const position = { x: 1, y: 0, z: 0 };
  world.restoreLayer({ id: "Ground", name: "Ground" });
  world.placeVoxel("Ground", { position, blockId: 3 });
  world.placeVoxel("Ground", { position, blockId: 4, flipY: true, merge: true });

  return {
    world,
    blocksets: new BlocksetList()
  };
}

function removal(
  xs: number[],
  layerId?: string
) {
  return patchCommand(xs.flatMap((x) => [x, 0, 0, 0, 0]), { seq: 4 }, layerId);
}

describe("correctVoxelCommand", () => {
  test("patches the refused cells back to the server's value, both shapes included", () => {
    const merged = [1, 0, 0, 3, 0];

    assert.deepEqual(
      correctVoxelCommand(state(), removal([0, 1]), null),
      patchCommand([0, 0, 0, 0, 0, ...merged], { seq: 4 }, "Ground", [1, 4, 16])
    );
    assert.deepEqual(
      correctVoxelCommand(state(), removal([0, 1]), removal([0])),
      patchCommand(merged, { seq: 4 }, "Ground", [0, 4, 16])
    );
  });

  test("returns null for a write to a missing layer or a structural command", () => {
    const moved = mapCommand({
      action: "layer-moved",
      layerId: "Ground",
      metadata: { rank: "V" }
    });

    assert.equal(correctVoxelCommand(state(), removal([0], "missing"), null), null);
    assert.equal(correctVoxelCommand(state(), moved, null), null);
  });
});
