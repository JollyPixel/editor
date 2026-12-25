// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import {
  ObjectLayerRef,
  ObjectRef,
  parseLayerRef
} from "../../src/state/index.ts";
import {
  createLayeredWorld,
  DOOR,
  layerNames,
  objectsIn,
  TRIGGERS,
  voxelRef
} from "../helpers/mapLayers.ts";

// CONSTANTS
const kA = voxelRef("A");

describe("LayerRef", () => {
  test("round-trips every kind through a key of its own", () => {
    for (const [ref, key] of [
      [voxelRef("same"), "voxel:same"],
      [new ObjectLayerRef("same"), "object:same"],
      [new ObjectRef("zone:north/inside", "same"), "obj:zone:north/inside/same"]
    ] as const) {
      assert.equal(ref.key, key);
      assert.deepEqual(parseLayerRef(key), ref);
    }
  });

  test("compares refs by key", () => {
    assert.equal(kA.equals(voxelRef("A")), true);
    assert.equal(kA.equals(new ObjectLayerRef("A")), false);
    assert.equal(kA.equals(null), false);
  });

  test("tells which object layer it belongs to", () => {
    assert.deepEqual(
      [kA, TRIGGERS, DOOR].map((ref) => ref.objectLayer),
      [null, "Triggers", "Triggers"]
    );
    assert.deepEqual(DOOR.layer, TRIGGERS);
    assert.equal(DOOR.belongsTo("Triggers"), true);
    assert.equal(voxelRef("Triggers").belongsTo("Triggers"), false);
  });

  test("exists in the world until removed, asking first for a layer only", () => {
    const world = createLayeredWorld();
    const refs = [kA, DOOR, TRIGGERS];

    assert.match(kA.removalMessage(world) ?? "", /"A"/);
    assert.equal(
      TRIGGERS.removalMessage(world),
      "Delete the object layer \"Triggers\" and its 1 object(s)?"
    );
    assert.equal(DOOR.removalMessage(world), null);

    for (const ref of refs) {
      assert.equal(ref.exists(world), true, ref.key);
      ref.removeFrom(world);
      assert.equal(ref.exists(world), false, ref.key);
    }
    assert.deepEqual(layerNames(world), ["C", "B"]);
  });

  test("updates the object it points to", () => {
    const world = createLayeredWorld();

    assert.equal(DOOR.update(world, { name: "Gate" }), true);
    assert.equal(objectsIn(world, "Triggers")[0].name, "Gate");
  });
});
