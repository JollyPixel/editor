// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { foldAssetEvent } from "@jolly-pixel/asset-server";
import {
  BlocksetList,
  VoxelTransform,
  VoxelWorld,
  type VoxelPatch,
  type VoxelWorldCommandTarget
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { VOXEL_MAP_COMMAND } from "../../../src/asset/voxelMap.ts";
import { voxelMapAssetKind } from "../../../src/asset/voxelMapAssetKind.ts";
import {
  upcastVoxelCommand,
  voxelCommandSchema
} from "../../../src/network/server.ts";
import {
  flatPatch,
  patchEntries,
  patchPartners
} from "../../helpers/voxelPatch.ts";

// CONSTANTS
const kHeader = {
  clientId: "A",
  seq: 4,
  timestamp: 10
};
const kOrigin = { x: 0, y: 0, z: 0 };
const kBeside = { x: 1, y: 0, z: 0 };

function makeState(): VoxelWorldCommandTarget {
  const world = new VoxelWorld(16);
  world.restoreLayer({ id: "Ground", name: "Ground" });
  world.placeVoxel("Ground", { position: kOrigin, blockId: 3 });

  return {
    world,
    blocksets: new BlocksetList()
  };
}

function upcastPatch(
  stored: Record<string, unknown>,
  state?: VoxelWorldCommandTarget
): VoxelPatch {
  const upcast = voxelCommandSchema.parse(upcastVoxelCommand(stored, state));
  assert.equal(upcast.action, "voxels-patched");
  assert.equal(upcast.layerId, "Ground");

  return upcast.metadata;
}

describe("upcastVoxelCommand", () => {
  test("returns a command in the current form as stored", () => {
    const patched = {
      ...kHeader,
      action: "voxels-patched",
      layerId: "Ground",
      metadata: flatPatch([0, 0, 0, 1, 0])
    };
    const placed = {
      ...kHeader,
      action: "position-updated",
      layerId: "Ground",
      metadata: { position: kBeside }
    };

    assert.strictEqual(upcastVoxelCommand(patched), patched);
    assert.strictEqual(upcastVoxelCommand(placed), placed);
  });

  test("keeps the header of the command it rewrites", () => {
    assert.deepEqual(
      upcastVoxelCommand({
        ...kHeader,
        basis: 3,
        action: "voxel-removed",
        layerId: "Ground",
        metadata: { position: kBeside }
      }),
      {
        ...kHeader,
        basis: 3,
        action: "voxels-patched",
        layerId: "Ground",
        metadata: flatPatch([1, 0, 0, 0, 0])
      }
    );
  });

  test("rewrites a single voxel with its transform", () => {
    const patch = upcastPatch({
      ...kHeader,
      action: "voxel-set",
      layerId: "Ground",
      metadata: {
        position: kBeside,
        blockId: 7,
        rotation: 1,
        flipX: false,
        flipZ: false,
        flipY: true
      }
    });

    assert.deepEqual(patchEntries(patch), [
      {
        ...kBeside,
        blockId: 7,
        transform: VoxelTransform.pack({ rotation: 1, flipY: true })
      }
    ]);
  });

  test("rewrites bulk writes and removals in order", () => {
    const set = upcastPatch({
      ...kHeader,
      action: "voxels-set",
      layerId: "Ground",
      metadata: {
        entries: [
          { position: kOrigin, blockId: 2 },
          { position: kBeside, blockId: 2, rotation: 2 }
        ]
      }
    });
    const removed = upcastPatch({
      ...kHeader,
      action: "voxels-removed",
      layerId: "Ground",
      metadata: {
        entries: [{ position: kBeside }, { position: kOrigin }]
      }
    });

    assert.deepEqual(patchEntries(set), [
      { ...kOrigin, blockId: 2, transform: 0 },
      {
        ...kBeside,
        blockId: 2,
        transform: VoxelTransform.pack({ rotation: 2 })
      }
    ]);
    assert.deepEqual(patchEntries(removed), [
      { ...kBeside, blockId: 0, transform: 0 },
      { ...kOrigin, blockId: 0, transform: 0 }
    ]);
  });

  test("rewrites a flat patch with its merged cells", () => {
    const patch = upcastPatch({
      ...kHeader,
      action: "voxels-patched",
      layerId: "Ground",
      metadata: {
        cells: [4, 0, 0, 0, 0, 5, 1, 2, 3, 6],
        partners: [1, 8, 2]
      }
    });

    assert.deepEqual(patch, flatPatch(
      [4, 0, 0, 0, 0, 5, 1, 2, 3, 6],
      [1, 8, 2]
    ));
  });

  describe("merged writes", () => {
    const kMerging = {
      ...kHeader,
      action: "voxels-set",
      layerId: "Ground",
      metadata: {
        entries: [
          { position: kOrigin, blockId: 5, merge: true },
          { position: kBeside, blockId: 5, merge: true },
          { position: kOrigin, blockId: 6, merge: true }
        ]
      }
    };

    test("resolves them against the state they are folded into", () => {
      const patch = upcastPatch(kMerging, makeState());

      assert.deepEqual(patchEntries(patch), [
        { ...kOrigin, blockId: 3, transform: 0 },
        { ...kBeside, blockId: 5, transform: 0 },
        { ...kOrigin, blockId: 6, transform: 0 }
      ]);
      assert.deepEqual(patchPartners(patch), [0, 5, 0]);
    });

    test("cannot be rewritten without the state", () => {
      assert.strictEqual(upcastVoxelCommand(kMerging), null);
    });

    test("fold to the cells the write produced when it was stored", () => {
      const handler = voxelMapAssetKind({ chunkSize: 16 });
      const state = handler.create("asset-1");
      state.world.restoreLayer({ id: "Ground", name: "Ground" });
      state.world.placeVoxel("Ground", { position: kOrigin, blockId: 3 });

      foldAssetEvent(handler, state, {
        eventId: 1,
        eventVersion: 1,
        assetId: "asset-1",
        assetType: "voxelmap",
        eventType: VOXEL_MAP_COMMAND,
        eventData: {
          ...kHeader,
          action: "voxel-set",
          layerId: "Ground",
          metadata: {
            position: kOrigin,
            blockId: 5,
            rotation: 0,
            flipX: false,
            flipZ: false,
            flipY: false,
            merge: true
          }
        },
        actor: { type: "user", id: "a" },
        createdAt: ""
      });

      const cell = state.world.voxelAt(kOrigin);
      assert.deepEqual(
        [cell?.blockId, cell?.partner?.blockId].sort(),
        [3, 5]
      );
    });
  });

  describe("a position delta", () => {
    const kDelta = {
      ...kHeader,
      action: "position-updated",
      layerId: "Ground",
      metadata: { delta: { x: 2, y: 0, z: -1 } }
    };

    test("becomes the position it moved the layer to", () => {
      const state = makeState();
      state.world.placeLayer("Ground", { x: 10, y: 1, z: 0 });

      assert.deepEqual(upcastVoxelCommand(kDelta, state), {
        ...kHeader,
        action: "position-updated",
        layerId: "Ground",
        metadata: { position: { x: 12, y: 1, z: -1 } }
      });
    });

    test("cannot be rewritten without the state", () => {
      assert.strictEqual(upcastVoxelCommand(kDelta), null);
    });
  });
});
