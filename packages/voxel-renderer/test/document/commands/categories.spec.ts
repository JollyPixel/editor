// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  isBlocksetDocumentCommand,
  isVoxelBlendGroupCommand,
  isVoxelBlockCommand,
  isVoxelEditCommand,
  isVoxelLayerCommand,
  isVoxelLayerGeometryCommand,
  isVoxelObjectLayerCommand,
  isVoxelMaterialGroupCommand,
  isVoxelRechunkCommand,
  isVoxelTemplateCommand,
  isVoxelBlocksetCommand,
  isVoxelWorldCommand,
  BLOCKSET_DOCUMENT_COMMAND_ACTIONS,
  VOXEL_BLEND_GROUP_COMMAND_ACTIONS,
  VOXEL_BLOCK_COMMAND_ACTIONS,
  VOXEL_COMMAND_ACTIONS,
  VOXEL_LAYER_COMMAND_ACTIONS,
  VOXEL_MATERIAL_GROUP_COMMAND_ACTIONS,
  VOXEL_RECHUNK_COMMAND_ACTIONS,
  VOXEL_TEMPLATE_COMMAND_ACTIONS,
  VOXEL_BLOCKSET_COMMAND_ACTIONS,
  VOXEL_WORLD_COMMAND_ACTIONS
} from "../../../src/document/commands/index.ts";

describe("command guards", () => {
  it("classifies each action into exactly one category", () => {
    for (const action of VOXEL_COMMAND_ACTIONS) {
      const command = { action };
      const matches = [
        isVoxelLayerCommand(command),
        isVoxelTemplateCommand(command),
        isVoxelRechunkCommand(command),
        isVoxelBlockCommand(command),
        isVoxelBlocksetCommand(command),
        isVoxelMaterialGroupCommand(command),
        isVoxelBlendGroupCommand(command)
      ].filter(Boolean);

      assert.equal(matches.length, 1, action);
    }
  });

  it("splits voxel edits and object layer edits out of the layer actions", () => {
    const edits = VOXEL_COMMAND_ACTIONS.filter(
      (action) => isVoxelEditCommand({ action })
    );
    const objects = VOXEL_COMMAND_ACTIONS.filter(
      (action) => isVoxelObjectLayerCommand({ action })
    );

    assert.deepEqual(edits, [
      "voxel-set",
      "voxel-removed",
      "voxels-set",
      "voxels-removed",
      "voxels-patched",
      "layer-transformed"
    ]);
    assert.equal(objects.length, 7);
    assert.ok([...edits, ...objects].every(
      (action) => isVoxelLayerCommand({ action })
    ));
  });

  it("adds the position actions to the edits as layer geometry", () => {
    const geometry = VOXEL_COMMAND_ACTIONS.filter(
      (action) => isVoxelLayerGeometryCommand({ action })
    );

    assert.deepEqual(geometry, [
      "position-updated",
      "position-rebased",
      "voxel-set",
      "voxel-removed",
      "voxels-set",
      "voxels-removed",
      "voxels-patched",
      "layer-transformed"
    ]);
  });

  it("lists every category action once", () => {
    assert.equal(
      new Set(VOXEL_COMMAND_ACTIONS).size,
      VOXEL_LAYER_COMMAND_ACTIONS.length +
      VOXEL_TEMPLATE_COMMAND_ACTIONS.length +
      VOXEL_RECHUNK_COMMAND_ACTIONS.length +
      VOXEL_BLOCK_COMMAND_ACTIONS.length +
      VOXEL_BLOCKSET_COMMAND_ACTIONS.length +
      VOXEL_MATERIAL_GROUP_COMMAND_ACTIONS.length +
      VOXEL_BLEND_GROUP_COMMAND_ACTIONS.length
    );
  });

  it("splits the vocabulary between world and blockset document commands", () => {
    for (const action of VOXEL_COMMAND_ACTIONS) {
      const command = { action };

      assert.notEqual(
        isVoxelWorldCommand(command),
        isBlocksetDocumentCommand(command),
        action
      );
    }
    for (const action of ["tile-size-updated", "material-group-renamed"]) {
      assert.equal(isBlocksetDocumentCommand({ action }), true, action);
      assert.equal(isVoxelWorldCommand({ action }), false, action);
    }
    assert.deepEqual(
      [...VOXEL_WORLD_COMMAND_ACTIONS, ...BLOCKSET_DOCUMENT_COMMAND_ACTIONS].sort(),
      [
        ...VOXEL_COMMAND_ACTIONS,
        "tile-size-updated",
        "material-group-renamed"
      ].sort()
    );
  });

  it("rejects an action outside the vocabulary", () => {
    const command = { action: "world-replace" };

    assert.equal(isVoxelLayerCommand(command), false);
    assert.equal(isVoxelBlockCommand(command), false);
    assert.equal(isVoxelBlocksetCommand(command), false);
    assert.equal(isVoxelMaterialGroupCommand(command), false);
    assert.equal(isVoxelWorldCommand(command), false);
    assert.equal(isBlocksetDocumentCommand(command), false);
  });
});
