// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { gizmoSnap } from "#src/features/viewport/transform/gizmoSnap.ts";
import { SceneGizmo } from "#src/features/viewport/transform/SceneGizmo.ts";
import { SCENE_PREFERENCES } from "#src/preferences.ts";
import { mapLevel } from "../helpers/levels.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

describe("SceneGizmo", () => {
  test("shows on the selected actor, unless one of its components is focused or it is locked", () => {
    const editing = createSceneEditing(mapLevel());
    const { document: level, scene, selection } = editing;
    const objects = new Set(scene.children);
    const gizmo = new SceneGizmo({
      ...editing,
      flyControls: {
        camera: { threeCamera: new THREE.PerspectiveCamera() },
        enabled: true
      },
      canvas: document.createElement("canvas"),
      draft: editing.draft.transforms,
      settings: editing.gizmo
    });
    const [helper] = scene.children.filter((child) => !objects.has(child));

    for (const [step, act, visible] of [
      ["nothing selected", () => undefined, false],
      ["selected", () => selection.select(["island"]), true],
      ["focused", () => selection.focus({ ownerId: "island", componentId: "map" }), false],
      ["selected again", () => selection.select(["island"]), true],
      ["locked", () => level.lock("island", true), false]
    ] as const) {
      act();
      assert.equal(helper.visible, visible, step);
    }

    gizmo.dispose();
    assert.equal(scene.children.includes(helper), false);
  });
});

test("gizmoSnap snaps to cell centers, or grid lines for corner content or the lines setting", () => {
  const snap = {
    translate: 1,
    grid: 0,
    rotate: Math.PI / 12,
    scale: 0.1
  };
  for (const [overrides, origin, expected] of [
    [{}, "center", {}],
    [{ snap: true, snapMove: 2, snapRotate: 90 }, "center", {
      ...snap,
      translate: 2,
      grid: 1,
      rotate: Math.PI / 2
    }],
    [{ snap: true }, "corner", snap],
    [{ snap: true, snapTo: "lines" }, "center", snap]
  ] as const) {
    const preferences = new Preferences({ overrides: [["scene", overrides]] });

    assert.deepEqual(
      gizmoSnap(preferences.values(SCENE_PREFERENCES), origin),
      expected,
      JSON.stringify(overrides)
    );
  }
});
