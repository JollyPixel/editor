// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { VoxelWorld } from "@jolly-pixel/voxel.renderer";
import { Grants } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import {
  createWorldHistory,
  mapSteps
} from "../../helpers/mapHistory.ts";
import { createEditorMap } from "../../helpers/editorMap.ts";
import { mapAccess } from "../../helpers/mapAccess.ts";
import { CellRegion } from "../../../src/features/placement/CellRegion.ts";
import { MapPlacement } from "../../../src/features/placement/MapPlacement.ts";
import {
  MAP_CAPABILITY_TABLE,
  type MapCapability
} from "../../../src/access/MapAccess.ts";
import { SelectionStore } from "../../../src/state/index.ts";

// CONSTANTS
const kDraftRegion = CellRegion.spanning(
  { x: 0, y: 0, z: 0 },
  { x: 4, y: 4, z: 4 }
);

function setup() {
  const world = new VoxelWorld();
  const selection = new SelectionStore();
  const access = mapAccess();
  const placement = new MapPlacement({
    world,
    history: mapSteps(createWorldHistory(world)),
    selection,
    editorMap: createEditorMap(world),
    access
  });
  world.addLayer("Draft");
  world.addLayer("Ground");
  world.placeVoxelBulk("Draft", [
    {
      position: { x: 0, y: 0, z: 0 },
      blockId: 1
    },
    {
      position: { x: 1, y: 0, z: 0 },
      blockId: 2
    }
  ]);
  selection.selectVoxelLayer("Ground");
  const draftTemplate = world.templates.createFromLayer("Draft", { name: "Draft" });
  assert.ok(draftTemplate);
  const templateId = draftTemplate.id;

  return {
    world,
    access,
    placement,
    templateId
  };
}

describe("MapPlacement access", () => {
  test("starts no session that writes what the role can only view", () => {
    const { world, access, placement, templateId } = setup();
    access.current = MAP_CAPABILITY_TABLE.none;

    assert.equal(placement.placeTemplate(templateId, { x: 0, y: 0, z: 0 }), false);
    assert.equal(placement.transformLayer("Draft"), false);
    assert.equal(placement.liftRegion("Draft", kDraftRegion), false);
    assert.equal(placement.placing, false);
    const draftLayer = world.findLayer("Draft");
    assert.ok(draftLayer);
    assert.equal(draftLayer.voxelCount, 2);
  });

  test("keeps an open placement uncommitted once the role loses voxel writes", () => {
    const { world, access, placement, templateId } = setup();
    placement.placeTemplate(templateId, { x: 10, y: 0, z: 10 });

    access.current = new Grants<MapCapability>(["layers"]);

    assert.equal(placement.commit(), false);
    assert.equal(placement.placing, true);
    const groundLayer = world.findLayer("Ground");
    assert.ok(groundLayer);
    assert.equal(groundLayer.voxelCount, 0);
    assert.equal(placement.transformLayer("Draft"), true);
  });
});
