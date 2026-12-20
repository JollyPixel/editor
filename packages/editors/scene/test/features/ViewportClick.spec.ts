// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { ViewportClick } from "../../src/features/viewport/ViewportClick.ts";
import type { AnchorPicksEvents } from "../../src/state/AnchorPicks.ts";
import { SelectionStore } from "../../src/state/SelectionStore.ts";
import { createEditWorld } from "../helpers/editWorld.ts";
import { NO_EXPANDED_ACTORS } from "../helpers/expandedActors.ts";

function clickedScene() {
  const { world, sceneManager } = createEditWorld();
  const document = new SceneDocument();
  const wallId = document.addActor({ name: "Wall" });
  assert.ok(wallId !== null);
  const crateId = document.addActor({ name: "Crate" });
  assert.ok(crateId !== null);

  const ids = new Map<THREE.Object3D, string>();
  for (const [id, y] of [[wallId, 5], [crateId, 0]] as const) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
    box.position.set(0, y, 0);
    sceneManager.graph.scene.add(box);
    ids.set(box, id);
  }
  sceneManager.graph.scene.updateMatrixWorld(true);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.set(0, 10, 0);
  camera.rotation.set(-Math.PI / 2, 0, 0);
  camera.updateMatrixWorld(true);

  const buttons = {
    pressed: false,
    released: false
  };
  const input = {
    mouse: {
      wasJustPressed: () => buttons.pressed,
      wasJustReleased: () => buttons.released,
      isDown: () => false,
      positionTo: (target: THREE.Vector2) => target.set(0, 0),
      viewportPositionTo: (target: THREE.Vector2) => target.set(0, 0)
    },
    keyboard: {
      isDown: () => false,
      wasJustPressed: () => false
    }
  };
  Object.assign(world, { input });

  const selection = new SelectionStore(document, NO_EXPANDED_ACTORS);
  const click = new ViewportClick(world.createActor("viewport-click"), {
    camera: {
      camera,
      enterOrbitFocus: () => undefined
    },
    targets: {
      findActorId: (object) => ids.get(object) ?? null
    },
    locks: document.tree,
    anchors: {
      pick: () => null
    },
    anchorPicks: new Emitter<AnchorPicksEvents>(),
    selection,
    mover: {
      dragging: false,
      begin: () => false,
      move: () => undefined,
      end: () => undefined,
      cancel: () => undefined
    },
    tools: []
  });

  return {
    document,
    selection,
    wallId,
    crateId,
    click(): void {
      buttons.pressed = true;
      click.update();
      buttons.pressed = false;
      buttons.released = true;
      click.update();
      buttons.released = false;
    }
  };
}

describe("ViewportClick", () => {
  test("selects the actor under the pointer", () => {
    const { selection, wallId, click } = clickedScene();

    click();

    assert.deepEqual(selection.ids, [wallId]);
  });

  test("clicks through a locked actor to the one behind it", () => {
    const { document, selection, wallId, crateId, click } = clickedScene();
    document.lock(wallId, true);

    click();
    assert.deepEqual(selection.ids, [crateId]);

    document.lock(crateId, true);
    click();
    assert.deepEqual(selection.ids, []);
  });
});
