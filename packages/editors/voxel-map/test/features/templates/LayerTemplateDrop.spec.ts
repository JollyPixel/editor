// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import {
  LayerTemplateDrop,
  type DropZoneBounds
} from "../../../src/features/templates/LayerTemplateDrop.ts";
import {
  DOOR,
  voxelRef
} from "../../helpers/mapLayers.ts";

// CONSTANTS
const kZone: DropZoneBounds = {
  left: 0,
  right: 100,
  top: 0,
  bottom: 100
};
const kGround = voxelRef("Ground").key;
const kDrag = {
  movedIds: [kGround],
  clientX: 50,
  clientY: 50
};

function createDrop(
  editable = true,
  bounds: DropZoneBounds | null = kZone
) {
  const saved: string[] = [];
  const zone = {
    highlighted: false,
    bounds: () => bounds,
    highlight: (active: boolean) => {
      zone.highlighted = active;
    }
  };
  const drop = new LayerTemplateDrop({
    zone,
    editable: () => editable,
    save: (layerName) => saved.push(layerName)
  });

  return {
    drop,
    saved,
    zone
  };
}

describe("LayerTemplateDrop", () => {
  test("highlights while voxel layers are over the zone, and saves each one dropped", () => {
    const { drop, saved, zone } = createDrop();
    const drag = {
      ...kDrag,
      movedIds: [kGround, voxelRef("Deco").key]
    };

    assert.equal(drop.over(drag), true);
    assert.equal(zone.highlighted, true);
    drop.leave();
    assert.equal(zone.highlighted, false);
    assert.deepEqual(saved, []);

    drop.over(drag);
    drop.drop(drag);
    assert.equal(zone.highlighted, false);
    assert.deepEqual(saved, ["Ground", "Deco"]);
  });

  test("refuses points outside the zone, objects and a role without templates", () => {
    for (const [title, { drop, zone }, patch] of [
      ["left", createDrop(), { clientX: -1 }],
      ["right", createDrop(), { clientX: 101 }],
      ["above", createDrop(), { clientY: -1 }],
      ["below", createDrop(), { clientY: 101 }],
      ["object", createDrop(), { movedIds: [kGround, DOOR.key] }],
      ["nothing", createDrop(), { movedIds: [] }],
      ["no zone", createDrop(true, null), {}],
      ["read-only", createDrop(false), {}]
    ] as const) {
      assert.equal(drop.over({ ...kDrag, ...patch }), false, title);
      assert.equal(zone.highlighted, false, title);
    }
  });
});
