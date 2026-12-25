// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { ObjectAreaScene } from "../../../../src/features/layers/objects/ObjectAreaScene.ts";
import { LayerVisibilityStore } from "../../../../src/features/layers/LayerVisibilityStore.ts";
import { ObjectRef } from "../../../../src/state/index.ts";
import { sceneActor } from "../../../helpers/actors.ts";
import {
  createLayeredWorld,
  DOOR,
  TRIGGERS
} from "../../../helpers/mapLayers.ts";
import { cell } from "../../../helpers/voxels.ts";

function setup() {
  const world = createLayeredWorld();
  const actor = sceneActor();
  const visibility = new LayerVisibilityStore();
  const removing: string[] = [];
  const scene = new ObjectAreaScene({
    actor,
    world,
    visibility,
    onRemoving: (key) => removing.push(key)
  });

  return {
    world,
    visibility,
    removing,
    scene,
    drawn: () => actor.node.object3D.children.length
  };
}

describe("ObjectAreaScene", () => {
  test("shows a known object only while its layer and itself are visible", () => {
    const { world, visibility, scene } = setup();
    assert.equal(scene.shown(DOOR.key), true);
    assert.equal(scene.shown(new ObjectRef("Triggers", "missing").key), false);

    for (const key of [TRIGGERS.key, DOOR.key]) {
      visibility.override(key, false);
      assert.equal(scene.shown(DOOR.key), false, key);
      visibility.override(key, true);
    }

    world.objectLayers.update("Triggers", { visible: false });
    assert.equal(scene.shown(DOOR.key), true);
  });

  test("draws one area per object, follows its edits and drops it once gone", () => {
    const { world, removing, scene, drawn } = setup();
    scene.syncAll();
    const area = scene.area(DOOR.key);
    assert.equal(drawn(), 1);

    DOOR.update(world, { x: 5, width: 3, name: "Gate" });
    scene.syncLayer("Triggers", DOOR.key);
    assert.equal(area?.position.x, 0);
    scene.syncLayer("Triggers");
    assert.equal(scene.area(DOOR.key), area);
    assert.deepEqual(
      [area?.position.x, area?.size.x, area?.displayName],
      [5, 3, "Gate"]
    );

    DOOR.removeFrom(world);
    scene.syncLayer("Triggers");
    assert.deepEqual([drawn(), removing], [0, [DOOR.key]]);
  });

  test("drops the areas of a removed layer, and every area on dispose", () => {
    const { world, scene, drawn } = setup();
    world.objectLayers.addObject("Spawns", {
      id: "spawn",
      name: "Spawn",
      visible: true,
      ...cell(0, 0, 0)
    });
    scene.syncAll();
    assert.equal(drawn(), 2);

    world.objectLayers.remove("Triggers");
    scene.syncAll();
    assert.deepEqual([...scene.entries].map(([key]) => key), ["obj:Spawns/spawn"]);

    scene.dispose();
    assert.equal(drawn(), 0);
  });
});
