// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import { MaterialGroup } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  BlockMenu,
  type BlockMenuScope,
  type BlockMenuTarget
} from "../../../../src/features/blocks/library/BlockMenu.ts";
import { MapMaterial } from "../../../../src/features/materials/MapMaterial.ts";
import { TERRAIN_SLOT } from "../../../helpers/mapMaterials.ts";
import { choices } from "../../../helpers/menus.ts";

// CONSTANTS
const kBlockId = 7;
const kPoint = {
  x: 0,
  y: 0
};
const kMaterials = ["material:terrain/Gold", "material:terrain/Wood", "new-material"];

function material(
  name: string,
  blockIds: number[] = []
): MapMaterial {
  return new MapMaterial({
    slot: TERRAIN_SLOT,
    finish: new MaterialGroup({ id: TERRAIN_SLOT.qualifyGroupId(name) }),
    blockIds
  });
}

function open(
  target: Partial<BlockMenuTarget> = {},
  scope: BlockMenuScope = "blocks"
) {
  const ran: string[] = [];
  const session = new BlockMenu({
    blockId: kBlockId,
    materials: [material("Gold"), material("Wood")],
    editable: true,
    clearable: true,
    ...target
  }).session(scope, {
    exists: () => true,
    run: (command) => {
      ran.push(command);
    },
    assign: (chosen) => {
      ran.push(`assign:${chosen?.id ?? null}`);
    }
  });

  return {
    session,
    ran
  };
}

describe("BlockMenu", () => {
  it("offers what the block, its blockset and the pane allow", () => {
    const cases: [string, Parameters<typeof open>, string[]][] = [
      [
        "editable",
        [],
        ["edit", "duplicate", ...kMaterials, "copy-id", "remove-voxels", "delete"]
      ],
      ["read-only", [{ editable: false }], ["copy-id", "remove-voxels"]],
      ["not clearable", [{ editable: false, clearable: false }], ["copy-id"]],
      ["materials pane", [{}, "materials"], [...kMaterials, "copy-id"]],
      [
        "with a material",
        [{ materials: [material("Gold", [kBlockId]), material("Wood")] }, "materials"],
        ["material:terrain/Wood", "remove-material", "new-material", "copy-id"]
      ]
    ];

    for (const [title, options, expected] of cases) {
      assert.deepEqual(
        choices(open(...options).session.items).sort(),
        expected.sort(),
        title
      );
    }
  });

  it("assigns a chosen material and runs only the commands it shows", async() => {
    const readOnly = open({ editable: false });
    const materials = open({}, "materials");

    for (const command of ["copy-id", "delete", "material:terrain/Wood"]) {
      await readOnly.session.run(command, kPoint);
      await materials.session.run(command, kPoint);
    }

    assert.deepEqual(readOnly.ran, ["copy-id"]);
    assert.deepEqual(materials.ran, ["copy-id", "assign:terrain/Wood"]);
  });
});
