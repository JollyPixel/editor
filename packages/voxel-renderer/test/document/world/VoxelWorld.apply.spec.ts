// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { VoxelWorldContentCommand } from "../../../src/document/commands/index.ts";
import { makeLogger } from "../../helpers/fakes.ts";
import { flatPatch } from "../../helpers/voxelPatch.ts";
import { layerNames, makeWorld } from "../../helpers/world.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };

describe("VoxelWorld.applyCommand", () => {
  it("drops a command aimed at nothing, warning only for a voxel edit", () => {
    const { world, commands } = makeWorld("Known");
    const [{ id, rank }] = world.layers();
    const layerId = "Gone";
    const dropped: [VoxelWorldContentCommand, warns: boolean][] = [
      [{ action: "voxels-patched", layerId, metadata: flatPatch([0, 0, 0, 1, 0]) }, true],
      [
        {
          action: "layer-transformed",
          layerId,
          metadata: { rotation: 1, flipX: false, flipZ: false, flipY: false }
        },
        true
      ],
      [{ action: "merged", layerId, metadata: { targetLayerId: id } }, false],
      [{ action: "removed", layerId, metadata: {} }, false],
      [{ action: "position-updated", layerId, metadata: { position: kOrigin } }, false],
      [{ action: "object-removed", layerName: layerId, metadata: { objectId: "x" } }, false],
      [{ action: "layer-moved", layerId: id, metadata: { rank } }, false]
    ];
    for (const [command, warns] of dropped) {
      const warnings: string[] = [];
      assert.equal(world.applyCommand(command, makeLogger(warnings)), null, command.action);
      assert.equal(warnings.length, warns ? 1 : 0, command.action);
      assert.match(
        warnings[0] ?? "",
        warns ? new RegExp(`dropped '${command.action}' for unknown layer 'Gone'`) : /^$/
      );
    }
    assert.deepEqual(layerNames(world), ["Known"]);
    assert.deepEqual(commands, []);
  });

  it("returns the names it resolved to stay unique, without emitting", () => {
    const { world, layers: [{ id: layerId }], commands } = makeWorld("Ground");
    assert.equal(world.applyCommand({
      action: "added",
      layerId,
      metadata: { name: "Other", rank: "a", options: {} }
    }), null, "id already taken");
    assert.deepEqual(world.applyCommand({
      action: "added",
      layerId: "second",
      metadata: { name: "Ground", rank: "a", options: {} }
    }), {
      action: "added",
      layerId: "second",
      metadata: { name: "Ground (1)", rank: "a", options: {} }
    });
    const clone: VoxelWorldContentCommand = {
      action: "cloned",
      layerId,
      metadata: { cloneId: "copy", rank: "z", options: { name: "Ground" } }
    };
    assert.deepEqual(world.applyCommand(clone), {
      ...clone,
      metadata: { cloneId: "copy", rank: "z", options: { name: "Ground (2)" } }
    });
    assert.equal(world.applyCommand(clone), null, "clone already made");
    assert.deepEqual(world.applyCommand({
      action: "updated",
      layerId: "copy",
      metadata: { options: { name: "Ground" } }
    }), {
      action: "updated",
      layerId: "copy",
      metadata: { options: { name: "Ground (2)" } }
    });
    assert.deepEqual(layerNames(world), ["Ground (2)", "Ground (1)", "Ground"]);
    assert.deepEqual(commands, []);
  });

  it("returns only the patched cells that changed", () => {
    const { world, layers: [{ id: layerId }] } = makeWorld("Ground");
    world.placeVoxel("Ground", { position: kOrigin, blockId: 2 });
    const patch: VoxelWorldContentCommand = {
      action: "voxels-patched",
      layerId,
      metadata: flatPatch([0, 0, 0, 2, 0, 1, 0, 0, 3, 0])
    };
    assert.deepEqual(
      world.applyCommand(patch),
      { ...patch, metadata: flatPatch([1, 0, 0, 3, 0]) }
    );
    assert.equal(world.applyCommand(patch), null);
  });

  it("emits pending local edits before applying inside a transaction", () => {
    const { world, layers: [{ id: layerId }], commands } = makeWorld("Ground");
    world.transaction(() => {
      world.placeVoxel("Ground", { position: kOrigin, blockId: 2 });
      world.applyCommand({
        action: "voxels-patched",
        layerId,
        metadata: flatPatch([0, 0, 0, 3, 0])
      });
      world.placeVoxel("Ground", { position: { x: 1, y: 0, z: 0 }, blockId: 4 });
    });
    assert.deepEqual(
      commands.map((command) => "metadata" in command && command.metadata),
      [flatPatch([0, 0, 0, 2, 0]), flatPatch([1, 0, 0, 4, 0])]
    );
    assert.equal(world.voxelAt(kOrigin)?.blockId, 3);
  });
});
