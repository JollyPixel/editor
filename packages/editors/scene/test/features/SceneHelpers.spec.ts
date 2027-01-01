// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { AudioZoneDefinition } from "@jolly-pixel/backend.three";
import {
  ComponentChange,
  SceneDocument
} from "@jolly-pixel/asset.scene/client";
import { RIGID_BODY_DEFINITION } from "@jolly-pixel/asset.scene/runtime";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { SceneHelpers } from "#src/features/viewport/overlays/SceneHelpers.ts";
import { AudioZoneMarker } from "#src/features/viewport/overlays/markers/AudioZoneMarker.ts";
import { SCENE_PREFERENCES } from "#src/preferences.ts";
import { SelectionStore } from "#src/state/SelectionStore.ts";
import { at, component } from "../helpers/levels.ts";
import { createSceneBinding } from "../helpers/sceneBinding.ts";

function createZone(
  data: Record<string, unknown>
) {
  const document = new SceneDocument();
  document.addActor({
    id: "zone",
    name: "Zone",
    transform: { position: at(5), scale: at(2, 1, 1) },
    components: [component("sound", "AudioZone", data as never)]
  });
  const bound = createSceneBinding(
    document,
    new Systems.ComponentDefinitions().register(new AudioZoneDefinition())
  );
  const helpers = bound.world.createActor("helpers").addComponentAndGet(SceneHelpers, {
    binding: bound.binding,
    preferences: bound.preferences,
    selection: new SelectionStore(document, bound.binding)
  });

  return { ...bound, document, helpers };
}

describe("SceneHelpers", () => {
  test("keeps the actor outline when colliders are hidden", () => {
    const document = new SceneDocument();
    document.addActor({
      name: "Sphere",
      components: [component("body", "RigidBody", {
        colliders: [{ shape: { type: "box" } }]
      })]
    });
    const { world, binding, preferences } = createSceneBinding(
      document,
      new Systems.ComponentDefinitions().register(RIGID_BODY_DEFINITION)
    );
    const helpers = world.createActor("helpers").addComponentAndGet(SceneHelpers, {
      binding,
      preferences,
      selection: new SelectionStore(document, binding)
    });

    assert.equal(helpers.showsComponent("body"), true);
    preferences.update(SCENE_PREFERENCES, { colliders: false });
    assert.equal(helpers.showsComponent("body"), false);
  });

  test("only replaces the actor outline for a visible component helper", () => {
    const { helpers, preferences } = createZone({});

    assert.equal(helpers.showsComponent("sound"), true);
    assert.equal(helpers.showsComponent("missing"), false);
    preferences.update(SCENE_PREFERENCES, { helpers: false });
    assert.equal(helpers.showsComponent("sound"), false);
  });

  test("outlines an audio zone where its actor stands, redrawn when its shape changes", () => {
    const { document, world, helpers } = createZone({ size: at(2, 4, 6) });
    const { scene } = world.sceneManager.graph;
    const [root] = scene.children.filter((child) => child instanceof THREE.Group).slice(-1);
    function measure() {
      helpers.update();
      scene.updateMatrixWorld(true);
      const { min, max } = new THREE.Box3().setFromObject(root);

      return [min.toArray(), max.toArray()];
    }

    assert.deepEqual(measure(), [[3, -2, -3], [7, 2, 3]]);

    document.changeComponent("sound", new ComponentChange({
      data: { shape: "sphere", radius: 1 }
    }));
    assert.deepEqual(measure(), [[3, -1, -1], [7, 1, 1]]);
  });

  test("a zone counts in the bounds its actor is framed by", () => {
    const { binding, document } = createZone({ shape: "sphere", radius: 3 });
    function measure() {
      const { min, max } = binding.worldBounds(["zone"]);

      return [min.toArray(), max.toArray()];
    }
    assert.deepEqual(measure(), [[-1, -3, -3], [11, 3, 3]]);

    document.changeComponent("sound", new ComponentChange({
      data: { shape: "sphere", radius: 1 }
    }));
    assert.deepEqual(measure(), [[3, -1, -1], [7, 1, 1]]);
    assert.ok(binding.worldBounds(["other"]).isEmpty());
  });

  test("paints a selected zone in the highlight color, then back in its own", () => {
    const { binding } = createZone({ color: "#00ff00" });
    const [{ component: zone }] = binding.components();
    const marker = new AudioZoneMarker(zone as never);
    const [, , core] = marker.root.strokes;
    const painted = [false, true, false].map((selected) => {
      marker.root.selected = selected;
      marker.sync();

      return core.material.color.getHexString();
    });

    assert.deepEqual(painted, ["00ff00", "f5c46b", "00ff00"]);
  });
});
