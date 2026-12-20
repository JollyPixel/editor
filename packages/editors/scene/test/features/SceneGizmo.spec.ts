// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";
import { Preferences } from "@jolly-pixel/preferences";
import { SceneDocument } from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import { GizmoSettings } from "../../src/features/viewport/transform/GizmoSettings.ts";
import { SceneGizmo } from "../../src/features/viewport/transform/SceneGizmo.ts";
import { SelectionStore } from "../../src/state/SelectionStore.ts";
import { NO_EXPANDED_ACTORS } from "../helpers/expandedActors.ts";

describe("SceneGizmo", () => {
  test("hides the gizmo while a component of the selected actor is focused", () => {
    const scene = new THREE.Scene();
    const crate = new THREE.Object3D();
    scene.add(crate);
    const sceneDocument = new SceneDocument();
    const selection = new SelectionStore(sceneDocument, NO_EXPANDED_ACTORS);
    const gizmo = new SceneGizmo({
      camera: {
        camera: new THREE.PerspectiveCamera(),
        enabled: true
      },
      canvas: document.createElement("canvas"),
      scene,
      binding: {
        actor: (id) => (id === "crate" ? { node: { object3D: crate } } as never : null),
        actorEntry: () => null
      },
      document: sceneDocument,
      draft: {
        edit: () => undefined,
        commit: () => undefined,
        discard: () => undefined,
        settles: () => false
      },
      selection,
      settings: new GizmoSettings(),
      preferences: new Preferences(),
      components: {
        actorOrigin: () => "center"
      },
      access: {
        subscribe: () => () => undefined
      },
      writes: {
        canTransformInViewport: () => true
      }
    });
    const helper = scene.children.find((child) => child !== crate);
    assert.ok(helper);

    selection.select(["crate"]);
    assert.equal(helper.visible, true);

    selection.focus({ ownerId: "crate", componentId: "light" });
    assert.equal(helper.visible, false);

    selection.select(["crate"]);
    assert.equal(helper.visible, true);

    gizmo.dispose();
  });
});
