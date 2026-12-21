// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { ColliderShape } from "@jolly-pixel/physics";
import {
  RIGID_BODY_DEFAULTS,
  COLLIDER_SETTINGS_DEFAULTS
} from "@jolly-pixel/physics/ecs";

// Import Internal Dependencies
import { ColliderOutline } from "../../../src/components/physics/ColliderOutline.ts";
import { createThreeSceneSetup } from "../../helpers/scene/threeSceneSetup.ts";

interface ShapeCase {
  shape: ColliderShape;
  halfSize: THREE.Vector3Tuple;
}

// CONSTANTS
const kStretchedY: THREE.Vector3Tuple = [1, 2, 1];
const kShapeCases: Record<string, ShapeCase> = {
  box: {
    shape: {
      type: "box",
      halfExtents: { x: 0.5, y: 0.5, z: 0.5 }
    },
    halfSize: [0.5, 1, 0.5]
  },
  sphere: {
    shape: {
      type: "sphere",
      radius: 0.5
    },
    halfSize: [1, 1, 1]
  },
  capsule: {
    shape: {
      type: "capsule",
      halfHeight: 0.5,
      radius: 0.5
    },
    halfSize: [0.5, 1.5, 0.5]
  }
};

function outlineActor(
  shape: ColliderShape,
  scale: THREE.Vector3Tuple
) {
  const { world } = createThreeSceneSetup();
  const actor = world.createActor("collider");
  actor.transform.local.position = new THREE.Vector3(3, 0, 0);
  actor.transform.local.scale = new THREE.Vector3(...scale);
  const outline = actor.addComponentAndGet(ColliderOutline, {
    ...RIGID_BODY_DEFAULTS,
    colliders: [
      {
        ...COLLIDER_SETTINGS_DEFAULTS,
        shape,
        offset: { x: 0, y: 1, z: 0 }
      }
    ]
  });

  return {
    actor,
    outline,
    scene: world.sceneManager.graph.scene
  };
}

function drawnBounds(
  scene: THREE.Object3D
): THREE.Box3 {
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  scene.traverseVisible((object) => {
    if (object instanceof THREE.Mesh) {
      bounds.expandByObject(object);
    }
  });

  return bounds;
}

function drawsHiddenEdges(
  scene: THREE.Object3D
): boolean {
  let found = false;
  scene.traverseVisible((object) => {
    if (
      object instanceof THREE.Mesh &&
      object.geometry instanceof THREE.InstancedBufferGeometry &&
      object.geometry.instanceCount > 0 &&
      object.material instanceof THREE.Material &&
      object.material.depthFunc === THREE.GreaterDepth
    ) {
      found = true;
    }
  });

  return found;
}

function assertBounds(
  bounds: THREE.Box3,
  center: THREE.Vector3Tuple,
  halfSize: THREE.Vector3Tuple
): void {
  const size = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const middle = bounds.getCenter(new THREE.Vector3());
  for (const [index, axis] of (["x", "y", "z"] as const).entries()) {
    assert.ok(Math.abs(middle[axis] - center[index]) < 1e-6, `center ${axis}`);
    assert.ok(Math.abs(size[axis] - halfSize[index]) < 1e-6, `size ${axis}`);
  }
}

describe("ColliderOutline", () => {
  for (const [name, { shape, halfSize }] of Object.entries(kShapeCases)) {
    it(`outlines a ${name} at the size the body gets on a stretched actor`, () => {
      const { scene } = outlineActor(shape, kStretchedY);

      assertBounds(drawnBounds(scene), [3, 2, 0], halfSize);
    });
  }

  it("redraws when the actor scale changes", () => {
    const { actor, outline, scene } = outlineActor(kShapeCases.sphere.shape, [1, 1, 1]);

    actor.transform.local.scale = new THREE.Vector3(3, 1, 1);
    outline.update();

    assertBounds(drawnBounds(scene), [3, 1, 0], [1.5, 1.5, 1.5]);
  });

  it("follows the actor when it moves", () => {
    const { actor, outline, scene } = outlineActor(kShapeCases.box.shape, [1, 1, 1]);

    actor.transform.local.position = new THREE.Vector3(-2, 0, 4);
    outline.update();

    assertBounds(drawnBounds(scene), [-2, 1, 4], [0.5, 0.5, 0.5]);
  });

  it("hides with the actor", () => {
    const { actor, outline, scene } = outlineActor(kShapeCases.box.shape, [1, 1, 1]);

    actor.transform.visible = false;
    outline.update();

    assert.equal(drawnBounds(scene).isEmpty(), true);
  });

  it("draws no hidden edges by default", () => {
    const { outline, scene } = outlineActor(kShapeCases.box.shape, [1, 1, 1]);

    assert.equal(outline.seeThrough, false);
    assert.equal(drawsHiddenEdges(scene), false);
  });

  it("draws hidden edges while see-through, across redraws", () => {
    const { actor, outline, scene } = outlineActor(kShapeCases.box.shape, [1, 1, 1]);

    outline.seeThrough = true;
    assert.equal(drawsHiddenEdges(scene), true);

    actor.transform.local.scale = new THREE.Vector3(2, 1, 1);
    outline.update();
    assert.equal(drawsHiddenEdges(scene), true);

    outline.seeThrough = false;
    assert.equal(drawsHiddenEdges(scene), false);
  });

  it("draws nothing see-through when it has no colliders", () => {
    const { outline, scene } = outlineActor(kShapeCases.box.shape, [1, 1, 1]);

    outline.draw({
      ...RIGID_BODY_DEFAULTS,
      colliders: []
    });
    outline.seeThrough = true;

    assert.equal(drawsHiddenEdges(scene), false);
  });

  it("removes its lines from the scene when destroyed", () => {
    const { outline, scene } = outlineActor(kShapeCases.box.shape, [1, 1, 1]);

    outline.destroy();

    assert.equal(drawnBounds(scene).isEmpty(), true);
  });
});
