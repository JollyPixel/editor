// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  SceneDocument,
  type Vector3JSON
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { ActorMover } from "#src/features/viewport/ActorMover.ts";
import { SCENE_PREFERENCES } from "#src/preferences.ts";
import {
  at,
  component
} from "../helpers/levels.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";
import { cameraAt } from "../helpers/viewportCamera.ts";

// CONSTANTS
const kFree = {
  rest: false,
  free: true
};
const kRest = {
  rest: true,
  free: true
};
const kLight = { ownerId: "crate", componentId: "light" };

function createStage(
  crate: Vector3JSON = at(0, 1),
  lift = 0
) {
  const level = new SceneDocument();
  level.addActor({ id: "floor", name: "Floor", transform: { position: at(0, -0.5) } });
  level.addActor({ id: "table", name: "Table", transform: { position: at(5, 1) } });
  level.addActor({ id: "raised", name: "Raised", transform: { position: at(0, lift) } });
  level.addActor({
    id: "crate",
    name: "Crate",
    parentId: "raised",
    transform: { position: crate },
    components: [component("light", "Light")]
  });
  const editing = createSceneEditing(level);
  editing.addBox("floor", [20, 1, 20]);
  editing.addBox("table");
  editing.addBox("crate");
  editing.selection.select(["crate"]);
  const flyControls = {
    camera: { threeCamera: cameraAt(at(0, 10, 10), -Math.PI / 4) },
    enabled: true
  };
  const edits: (Vector3JSON | undefined)[] = [];
  editing.draft.subscribe("change", () => {
    const actor = level.tree.actor("crate");
    edits.push(actor && editing.draft.transform(actor).position);
    editing.scene.updateMatrixWorld(true);
  });

  return {
    ...editing,
    flyControls,
    edits,
    mover: new ActorMover({
      ...editing,
      flyControls,
      draft: editing.draft.transforms
    }),
    position: () => level.tree.actor("crate")?.transform.position,
    aimAt(
      ...point: [number, number, number]
    ): THREE.Raycaster {
      const { position } = flyControls.camera.threeCamera;

      return new THREE.Raycaster(position, new THREE.Vector3(...point).sub(position).normalize());
    }
  };
}

describe("ActorMover", () => {
  test("slides the grabbed actor on the ground, snapped to cell centers", () => {
    const { mover, flyControls, preferences, position, aimAt } = createStage();
    preferences.update(SCENE_PREFERENCES, { snap: true });

    assert.equal(mover.begin(aimAt(0, 2, 0), "ground"), true);
    assert.equal(flyControls.enabled, false);
    mover.move(aimAt(3.2, 2, 0.1), { rest: false, free: false });
    mover.end();

    assert.deepEqual(position(), at(3.5, 1, 0.5));
    assert.equal(flyControls.enabled, true);
  });

  test("grabs only the primary selection, handing it back from a focused component", () => {
    const { mover, selection, aimAt } = createStage();
    selection.focus(kLight);

    assert.equal(mover.begin(aimAt(5, 2, 0), "ground"), false);
    assert.deepEqual(selection.focused, kLight);

    assert.equal(mover.begin(aimAt(0, 2, 0), "ground"), true);
    assert.deepEqual([selection.ids, selection.focused], [["crate"], null]);
  });

  test("neither grabs nor drops a locked actor", () => {
    const { mover, document, commands, aimAt } = createStage(at(0, 3));
    document.lock("crate", true);
    commands.length = 0;

    assert.equal(mover.begin(aimAt(0, 4, 0), "ground"), false);
    assert.equal(mover.dropToGround(), false);
    assert.deepEqual(commands, []);
  });

  test("rests the actor on the surface under the pointer, seen through itself", () => {
    const { mover, edits, aimAt } = createStage();

    mover.begin(aimAt(0, 2, 0), "ground");
    mover.move(aimAt(0, 0, -1.5), kRest);
    mover.move(aimAt(5, 2, 0), kRest);

    assert.deepEqual(edits, [at(0, 1, -1.5), at(5, 3)]);
  });

  test("sends no edit while the pointer stays put, and discards the preview on cancel", () => {
    const { mover, flyControls, edits, commands, aimAt } = createStage();

    mover.begin(aimAt(0, 2, 0), "ground");
    mover.move(aimAt(2, 2, 0), kFree);
    mover.move(aimAt(2, 2, 0), kFree);
    assert.equal(edits.length, 1);

    mover.cancel();
    assert.deepEqual(edits.at(-1), at(0, 1));
    assert.deepEqual(commands, []);
    assert.deepEqual([flyControls.enabled, mover.dragging], [true, false]);
  });

  for (const [title, x, y] of [
    ["the surface below, in the parent's space", 5, 0],
    ["the ground plane when nothing lies below", 15, -2]
  ] as const) {
    test(`drops the actor onto ${title}, out of a focused component`, () => {
      const { mover, selection, position } = createStage(at(x, 3), 3);
      selection.focus(kLight);

      assert.equal(mover.dropToGround(), true);

      assert.deepEqual(position(), at(x, y));
      assert.deepEqual([selection.ids, selection.focused], [["crate"], null]);
    });
  }
});
