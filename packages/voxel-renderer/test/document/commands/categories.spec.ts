// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import * as commands from "../../../src/document/commands/index.ts";

// CONSTANTS
const kCategories = [
  [commands.isVoxelLayerCommand, commands.VOXEL_LAYER_COMMAND_ACTIONS],
  [commands.isVoxelTemplateCommand, commands.VOXEL_TEMPLATE_COMMAND_ACTIONS],
  [commands.isVoxelRechunkCommand, commands.VOXEL_RECHUNK_COMMAND_ACTIONS],
  [commands.isVoxelBlockCommand, commands.VOXEL_BLOCK_COMMAND_ACTIONS],
  [commands.isVoxelBlocksetCommand, commands.VOXEL_BLOCKSET_COMMAND_ACTIONS],
  [commands.isVoxelMaterialGroupCommand, commands.VOXEL_MATERIAL_GROUP_COMMAND_ACTIONS],
  [commands.isVoxelBlendGroupCommand, commands.VOXEL_BLEND_GROUP_COMMAND_ACTIONS]
] as const;
const kBlocksetOnlyActions = ["tile-size-updated", "material-group-renamed"];

function actionsMatching(
  guard: (command: { action: string; }) => boolean
): string[] {
  return [...commands.VOXEL_COMMAND_ACTIONS, ...kBlocksetOnlyActions, "world-replace"].filter(
    (action) => guard({ action })
  );
}

describe("command guards", () => {
  it("classify each action into exactly one category", () => {
    for (const [guard, actions] of kCategories) {
      assert.ok(actions.length > 0, guard.name);
      assert.deepEqual(actionsMatching(guard), [...actions], guard.name);
    }
    const all = kCategories.flatMap(([, actions]) => [...actions]);
    assert.deepEqual(all, [...commands.VOXEL_COMMAND_ACTIONS]);
    assert.equal(new Set(all).size, all.length);
  });

  it("split edits, geometry and object layers out of the layer actions", () => {
    const edits = ["voxels-patched", "layer-transformed"];
    assert.deepEqual(actionsMatching(commands.isVoxelEditCommand), edits);
    assert.deepEqual(
      actionsMatching(commands.isVoxelLayerGeometryCommand),
      ["position-updated", "position-rebased", ...edits]
    );
    assert.deepEqual(actionsMatching(commands.isVoxelObjectLayerCommand), [
      "object-layer-added",
      "object-layer-removed",
      "object-layer-updated",
      "object-added",
      "object-removed",
      "object-moved",
      "object-reordered",
      "object-updated"
    ]);
  });

  it("split the vocabulary between world and blockset document commands", () => {
    const world = actionsMatching(commands.isVoxelWorldCommand);
    const blockset = actionsMatching(commands.isBlocksetDocumentCommand);
    assert.deepEqual(world, [...commands.VOXEL_WORLD_COMMAND_ACTIONS]);
    assert.deepEqual(blockset, [...commands.BLOCKSET_DOCUMENT_COMMAND_ACTIONS]);
    assert.deepEqual(
      [...world, ...blockset].sort(),
      [...commands.VOXEL_COMMAND_ACTIONS, ...kBlocksetOnlyActions].sort()
    );
  });
});
