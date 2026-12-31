// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { AnchorMarkers } from "#src/features/viewport/overlays/AnchorMarkers.ts";
import {
  at,
  mapLevel,
  SPAWN
} from "../helpers/levels.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

function createMarkers() {
  const editing = createSceneEditing(mapLevel());
  const markers = editing.world
    .createActor("anchor-markers")
    .addComponentAndGet(AnchorMarkers, editing);

  return {
    ...editing,
    markers,
    pickAbove(
      x: number
    ) {
      markers.update();

      return markers.pick(new THREE.Ray(new THREE.Vector3(x, 10, 0), new THREE.Vector3(0, -1, 0)));
    }
  };
}

describe("AnchorMarkers", () => {
  test("marks the selected actor's anchors at the owner's pose until it is deselected or hidden", () => {
    const { document, selection, pickAbove } = createMarkers();
    document.transform("island", { position: at(1, 2) });
    assert.strictEqual(pickAbove(6), null);

    selection.select(["island"]);
    assert.deepEqual(pickAbove(6), { ownerId: "island", anchor: SPAWN });
    assert.strictEqual(pickAbove(5), null);

    document.changeVisibility("island", false);
    assert.strictEqual(pickAbove(6), null);
    document.changeVisibility("island", true);
    assert.notStrictEqual(pickAbove(6), null);

    selection.select([]);
    assert.strictEqual(pickAbove(6), null);
  });

  test("marks the anchor a selected child hangs from, until it is destroyed", () => {
    const { document, scene, markers, selection, pickAbove } = createMarkers();
    document.addActor({ id: "coin", name: "Coin", parentId: "island", anchor: SPAWN });

    selection.select(["coin"]);

    assert.deepEqual(pickAbove(5), { ownerId: "island", anchor: SPAWN });

    const { length } = scene.children;
    markers.actor.removeComponent(markers);
    markers.actor.world.sceneManager.endFrame();
    selection.select(["island"]);
    assert.strictEqual(scene.children.length, length - 1);
  });
});
