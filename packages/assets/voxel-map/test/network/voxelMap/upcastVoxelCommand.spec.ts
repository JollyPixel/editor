// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BlocksetList,
  VoxelTransform,
  VoxelWorld
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { upcastVoxelCommand } from "#src/network/voxelMap/upcastVoxelCommand.ts";
import {
  HEADER,
  mapCommand,
  ORIGIN,
  patchCommand
} from "../../helpers/commands.ts";

// CONSTANTS
const kHeader = { ...HEADER, basis: 3 };
const kBeside = { x: 1, y: 0, z: 0 };

function legacy(
  action: string,
  metadata: object
): object {
  return { ...kHeader, action, layerId: "Ground", metadata };
}

function makeState() {
  const world = new VoxelWorld(16);
  world.restoreLayer({ id: "Ground", name: "Ground" });
  world.placeVoxel("Ground", { position: ORIGIN, blockId: 3 });

  return {
    world,
    blocksets: new BlocksetList()
  };
}

describe("upcastVoxelCommand", () => {
  test("returns anything but a past form as stored", () => {
    for (const stored of [
      patchCommand([0, 0, 0, 1, 0]),
      mapCommand({
        action: "position-updated",
        layerId: "Ground",
        metadata: { position: kBeside }
      }),
      legacy("voxels-set", { entries: 3 }),
      { action: "voxel-set" },
      null
    ]) {
      assert.equal(upcastVoxelCommand(stored), stored);
    }
  });

  test("rewrites past voxel writes as patches, keeping their header, order and transforms", () => {
    const turned = VoxelTransform.pack({ rotation: 1, flipY: true });
    const cells = [4, 0, 0, 0, 0, 5, 1, 2, 3, 6];
    const cases: [stored: object, cells: number[], partners?: number[]][] = [
      [legacy("voxel-removed", { position: kBeside }), [1, 0, 0, 0, 0]],
      [
        legacy("voxel-set", { position: kBeside, blockId: 7, rotation: 1, flipY: true }),
        [1, 0, 0, 7, turned]
      ],
      [
        legacy("voxels-set", {
          entries: [
            { position: ORIGIN, blockId: 2 },
            { position: kBeside, blockId: 2, rotation: 2 }
          ]
        }),
        [0, 0, 0, 2, 0, 1, 0, 0, 2, VoxelTransform.pack({ rotation: 2 })]
      ],
      [
        legacy("voxels-removed", { entries: [{ position: kBeside }, { position: ORIGIN }] }),
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      ],
      [legacy("voxels-patched", { cells, partners: [1, 8, 2] }), cells, [1, 8, 2]],
      [legacy("voxels-patched", { cells }), cells]
    ];

    for (const [stored, expected, partners] of cases) {
      assert.deepEqual(
        upcastVoxelCommand(stored),
        patchCommand(expected, kHeader, "Ground", partners)
      );
    }
  });

  test("resolves merged writes and position deltas against the state, or not at all", () => {
    const state = makeState();
    state.world.placeLayer("Ground", { x: 0, y: 1, z: 3 });
    const above = { x: 0, y: 1, z: 3 };
    const merging = legacy("voxels-set", {
      entries: [
        { position: above, blockId: 5, merge: true },
        { position: kBeside, blockId: 5, merge: true },
        { position: above, blockId: 6, merge: true }
      ]
    });
    const moved = legacy("position-updated", { delta: { x: 2, y: 0, z: -1 } });

    assert.deepEqual(
      upcastVoxelCommand(merging, state),
      patchCommand([0, 1, 3, 3, 0, 1, 0, 0, 5, 0, 0, 1, 3, 6, 0], kHeader, "Ground", [0, 5, 0])
    );
    assert.deepEqual(
      upcastVoxelCommand(moved, state),
      legacy("position-updated", { position: { x: 2, y: 1, z: 2 } })
    );
    assert.equal(upcastVoxelCommand(merging), null);
    assert.equal(upcastVoxelCommand(moved), null);
  });
});
