// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import {
  MaterialGroup,
  type BlocksetSlot
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { MapMaterial } from "../../../src/features/materials/MapMaterial.ts";
import {
  MaterialShelves,
  type MaterialShelf
} from "../../../src/features/materials/MaterialShelves.ts";
import {
  DIRT_ID,
  GRASS_ID,
  ROCK_SLOT,
  TERRAIN_SLOT
} from "../../helpers/mapMaterials.ts";

// CONSTANTS
const kGold = new MaterialGroup({
  id: "terrain/gold",
  swatch: "#ffcc00",
  emissive: "#ff0000"
});
const kGoldNode = {
  id: "terrain/gold",
  label: "gold",
  detail: "2",
  renamable: true,
  swatch: {
    title: "Swatch: gold",
    color: "#ffcc00",
    ring: "#ff0000"
  }
};

function shelf(
  slot: BlocksetSlot,
  finish: MaterialGroup,
  blockIds: number[] = []
): MaterialShelf {
  return {
    blocksetId: slot.id,
    label: slot.id.toUpperCase(),
    slot,
    materials: [
      new MapMaterial({
        slot,
        finish,
        blockIds
      })
    ],
    editable: slot === TERRAIN_SLOT
  };
}

describe("MaterialShelves", () => {
  const terrain = shelf(TERRAIN_SLOT, kGold, [GRASS_ID, DIRT_ID]);
  const shelves = new MaterialShelves([
    terrain,
    shelf(ROCK_SLOT, new MaterialGroup({ id: "rock/dry" }))
  ]);

  it("lists one blockset's materials without a parent node", () => {
    assert.deepEqual(new MaterialShelves([terrain]).toTreeNodes(), [kGoldNode]);
  });

  it("groups materials under one node per blockset, locking a read-only one", () => {
    const [terrainNode, rockNode] = shelves.toTreeNodes();

    assert.deepEqual(terrainNode, {
      id: "blockset:terrain",
      label: "TERRAIN",
      detail: "1",
      children: [kGoldNode]
    });
    assert.deepEqual(rockNode.badges?.map((badge) => badge.icon), ["lock"]);
    assert.equal(rockNode.children?.[0].renamable, false);
    assert.equal(rockNode.children?.[0].detail, undefined);
    assert.equal(shelves.materialCount, 2);
    assert.equal(shelves.size, 2);
  });

  it("finds a material and the shelf of a material or blockset node", () => {
    const rockNode = MaterialShelves.shelfNodeId("rock");

    assert.equal(shelves.material("terrain/gold")?.name, "gold");
    assert.equal(shelves.material(rockNode), undefined);
    assert.equal(shelves.findShelf("terrain/gold"), terrain);
    assert.equal(shelves.findShelf(rockNode)?.label, "ROCK");
    assert.equal(shelves.has("rock/missing"), false);
    assert.deepEqual(shelves.editableShelves, [terrain]);
    assert.deepEqual(
      ["terrain/gold", "rock/dry", "missing"].map((id) => shelves.canEdit(id)),
      [true, false, false]
    );
    assert.deepEqual([...shelves].map((entry) => entry.blocksetId), ["terrain", "rock"]);
  });
});
