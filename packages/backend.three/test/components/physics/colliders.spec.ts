// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  RIGID_BODY_DEFAULTS,
  COLLIDER_SETTINGS_DEFAULTS,
  type SceneColliderShape
} from "@jolly-pixel/physics/ecs";

// Import Internal Dependencies
import { ColliderFill } from "../../../src/components/physics/ColliderFill.ts";
import { ColliderOutline } from "../../../src/components/physics/ColliderOutline.ts";
import { outlinePoints } from "../../../src/components/physics/outline.ts";
import { countDisposals } from "../../helpers/countDisposals.ts";
import { createTestWorld } from "../../helpers/scene/testWorld.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, z: 0 };
const kUnit = { x: 1, y: 1, z: 1 };
const kBox: SceneColliderShape = {
  type: "box",
  halfExtents: { x: 0.5, y: 0.5, z: 0.5 }
};
const kStretchedShapes: [SceneColliderShape, THREE.Vector3Tuple][] = [
  [kBox, [0.5, 1, 0.5]],
  [{ type: "sphere", radius: 0.5 }, [1, 1, 1]],
  [{ type: "capsule", halfHeight: 0.5, radius: 0.5 }, [0.5, 1.5, 0.5]]
];

function createCollider(
  shape: SceneColliderShape,
  sensor = false
) {
  return {
    ...COLLIDER_SETTINGS_DEFAULTS,
    shape,
    sensor,
    offset: { x: 0, y: 1, z: 0 }
  };
}

function outlineActor(
  shape: SceneColliderShape = kBox,
  scale = kUnit
) {
  const world = createTestWorld();
  const actor = world.createActor("collider");
  actor.transform.local.position = { x: 3, y: 0, z: 0 };
  actor.transform.local.scale = scale;
  const outline = actor.addComponentAndGet(ColliderOutline, {
    ...RIGID_BODY_DEFAULTS,
    colliders: [createCollider(shape)]
  });

  return { actor, outline, scene: world.sceneManager.graph.scene };
}

function drawnBounds(
  root: THREE.Object3D
): THREE.Box3 {
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  root.traverseVisible((object) => {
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
    found ||= object instanceof THREE.Mesh &&
      object.geometry instanceof THREE.InstancedBufferGeometry &&
      object.geometry.instanceCount > 0 &&
      object.material instanceof THREE.Material &&
      object.material.depthFunc === THREE.GreaterDepth;
  });

  return found;
}

function assertBounds(
  bounds: THREE.Box3,
  center: THREE.Vector3Tuple,
  halfSize: THREE.Vector3Tuple,
  message = "bounds"
): void {
  const expected = new THREE.Vector3(...center);
  const half = new THREE.Vector3(...halfSize);

  assert.ok(bounds.min.distanceTo(expected.clone().sub(half)) < 1e-6, message);
  assert.ok(bounds.max.distanceTo(expected.add(half)) < 1e-6, message);
}

describe("ColliderFill", () => {
  it("fills the collider at the size and offset the body gets, moved by the origin", () => {
    const fill = new ColliderFill();
    for (const [shape, halfSize] of kStretchedShapes) {
      fill.draw(createCollider(shape), { x: 1, y: 2, z: 1 }, { x: 3, y: 0, z: 0 });

      assertBounds(drawnBounds(fill), [3, 2, 0], halfSize, shape.type);
    }
  });

  it("keeps its geometry until the scaled shape changes, out of reach of raycasts", () => {
    const fill = new ColliderFill();
    fill.draw(createCollider(kBox), kUnit, kOrigin);
    const drawn = fill.geometry;
    fill.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(0, 10, 0),
      new THREE.Vector3(0, -1, 0)
    );

    assert.deepEqual(raycaster.intersectObject(fill), []);
    fill.draw(createCollider(kBox), kUnit, { x: 5, y: 0, z: 0 });
    assert.strictEqual(fill.geometry, drawn);
    fill.draw(createCollider(kBox), { x: 2, y: 1, z: 1 }, { x: 5, y: 0, z: 0 });
    assert.notStrictEqual(fill.geometry, drawn);

    const disposals = [countDisposals(fill.geometry), countDisposals(fill.material)];
    fill.dispose();
    assert.deepEqual(disposals.map((count) => count()), [1, 1]);
  });
});

describe("ColliderOutline", () => {
  it("outlines the edges of a triangle mesh, moved by its offset", () => {
    const shape = {
      type: "trimesh",
      vertices: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: Uint32Array.from([0, 1, 2])
    } as const;

    assert.deepEqual(
      outlinePoints({ ...COLLIDER_SETTINGS_DEFAULTS, shape, offset: { x: 0, y: 0, z: 2 } }),
      [0, 0, 2, 1, 0, 2, 1, 0, 2, 0, 1, 2, 0, 1, 2, 0, 0, 2]
    );
  });

  it("outlines each shape at the size the body gets on a stretched actor", () => {
    for (const [shape, halfSize] of kStretchedShapes) {
      const { scene } = outlineActor(shape, { x: 1, y: 2, z: 1 });

      assertBounds(drawnBounds(scene), [3, 2, 0], halfSize, shape.type);
    }
  });

  it("follows the scale, position and visibility of the actor until destroyed", () => {
    const { actor, outline, scene } = outlineActor(kStretchedShapes[1][0]);
    actor.transform.local.scale = { x: 3, y: 1, z: 1 };
    outline.update();
    assertBounds(drawnBounds(scene), [3, 1, 0], [1.5, 1.5, 1.5]);

    actor.transform.local.position = { x: -2, y: 0, z: 4 };
    outline.update();
    assertBounds(drawnBounds(scene), [-2, 1, 4], [1.5, 1.5, 1.5]);

    outline.shown = false;
    assert.ok(drawnBounds(scene).isEmpty());
    outline.shown = true;
    assert.ok(!drawnBounds(scene).isEmpty());

    actor.transform.visible = false;
    outline.update();
    assert.ok(drawnBounds(scene).isEmpty());

    actor.transform.visible = true;
    outline.update();
    outline.actor.removeComponent(outline);
    outline.actor.world.sceneManager.endFrame();
    assert.ok(drawnBounds(scene).isEmpty());
  });

  it("draws hidden edges only while see-through, across redraws", () => {
    const { actor, outline, scene } = outlineActor();
    assert.equal(outline.seeThrough, false);
    assert.equal(drawsHiddenEdges(scene), false);

    outline.seeThrough = true;
    assert.equal(drawsHiddenEdges(scene), true);
    actor.transform.local.scale = { x: 2, y: 1, z: 1 };
    outline.update();
    assert.equal(drawsHiddenEdges(scene), true);

    for (const [colliders, drawn] of [
      [[createCollider(kBox, true)], true],
      [[], false]
    ] as const) {
      outline.draw({ ...RIGID_BODY_DEFAULTS, colliders: [...colliders] });
      assert.equal(drawsHiddenEdges(scene), drawn);
    }
    outline.draw({ ...RIGID_BODY_DEFAULTS, colliders: [createCollider(kBox)] });
    outline.seeThrough = false;
    assert.equal(drawsHiddenEdges(scene), false);
  });
});
