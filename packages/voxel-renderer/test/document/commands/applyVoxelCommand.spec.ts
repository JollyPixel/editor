// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  applyVoxelCommand,
  type VoxelCommandTarget
} from "../../../src/document/commands/index.ts";
import { BlockRegistry, composeBlockId } from "../../../src/document/blocks/index.ts";
import {
  BlendGroupList,
  MaterialGroupList
} from "../../../src/document/materials/index.ts";
import { BlocksetList } from "../../../src/document/blocksets/index.ts";
import { VoxelWorld } from "../../../src/document/world/index.ts";
import {
  blockDefinedCmd,
  makeAddedCommand
} from "../../helpers/networkCommands.ts";
import { recordCommands } from "../../helpers/fakes.ts";

// CONSTANTS
const kAddC = {
  action: "blockset-added",
  blockset: { id: "c", asset: { id: "a1", kind: "blockset" } }
} as const;
const kRemoveA = {
  action: "blockset-removed",
  blocksetId: "a"
} as const;

function makeTarget(): VoxelCommandTarget {
  return {
    world: new VoxelWorld(4),
    blocks: new BlockRegistry(),
    blocksets: new BlocksetList([
      { id: "a", src: "a", tileSize: 16 },
      { id: "b", src: "b", tileSize: 16 }
    ]),
    materialGroups: new MaterialGroupList(),
    blendGroups: new BlendGroupList()
  };
}

describe("applyVoxelCommand", () => {
  it("routes each command to the list it edits, without emitting", () => {
    const target = makeTarget();
    const emitted = recordCommands(target.world);
    for (const command of [
      makeAddedCommand("Ground"),
      blockDefinedCmd({ id: 4 }),
      { action: "material-group-defined", group: { id: "gold", metalness: 1 } },
      { action: "blend-group-defined", group: { id: "grass", width: 3 } }
    ] as const) {
      assert.notEqual(applyVoxelCommand(target, command), null, command.action);
    }
    assert.ok(target.world.findLayer("Ground"));
    assert.equal(target.blocks.has(4), true);
    assert.equal(target.materialGroups.get("gold")?.metalness, 1);
    assert.equal(target.blendGroups.get("grass")?.width, 3);
    assert.deepEqual(emitted, []);
  });

  it("adds a blockset with the slot it received, removes one, and refuses the rest", () => {
    const target = makeTarget();
    assert.deepEqual(applyVoxelCommand(target, kAddC), {
      action: "blockset-added",
      blockset: { ...kAddC.blockset, slot: 2 }
    });
    assert.notEqual(applyVoxelCommand(target, kRemoveA), null);
    assert.equal(applyVoxelCommand(target, kRemoveA), null);
    assert.equal(applyVoxelCommand(target, kAddC), null);
    assert.deepEqual([...target.blocksets.ids()], ["b", "c"]);
  });

  it("never gives a new blockset the slot of voxels or templates a removed one left", () => {
    for (const holder of ["voxels", "template"]) {
      const target = makeTarget();
      const { world } = target;
      const position = { x: 0, y: 0, z: 0 };
      world.addLayer("Base");
      world.placeVoxel("Base", { position, blockId: composeBlockId(0, 1) });
      if (holder === "template") {
        world.templates.createFromLayer("Base", { name: "Kept" });
        world.removeVoxel("Base", { position });
      }
      applyVoxelCommand(target, kRemoveA);
      const added = applyVoxelCommand(target, kAddC);
      assert.equal(added?.action === "blockset-added" && added.blockset.slot, 2, holder);
    }
  });
});
