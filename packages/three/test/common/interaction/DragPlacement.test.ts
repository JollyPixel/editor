// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  DragPlacement,
  type DragPlacementPlane
} from "#src/common/interaction/DragPlacement.ts";

// CONSTANTS
const kDown = new THREE.Vector3(0, -1, 0);
const kSurface = { x: 4, y: 2, z: 3 };

function placement(
  plane: DragPlacementPlane
): DragPlacement {
  return new DragPlacement({
    plane,
    grab: { x: 0, y: 0, z: 0 },
    eye: { x: 0, y: 10, z: 10 },
    footprint: {
      position: { x: 0, y: 1, z: 0 },
      bounds: new THREE.Box3(
        new THREE.Vector3(0.5, 0, -0.5),
        new THREE.Vector3(1.5, 2, 0.5)
      )
    }
  });
}

function rayFrom(
  origin: THREE.Vector3Tuple,
  direction = kDown
): THREE.Ray {
  return new THREE.Ray(new THREE.Vector3(...origin), direction);
}

describe("DragPlacement", () => {
  test("slides on the ground, snapped per axis to the shifted grid", () => {
    const target = new THREE.Vector3();

    const moved = placement("ground").follow(rayFrom([2.3, 5, 0.7]), null, {
      translate: { x: 1, y: 1, z: 0.5 },
      grid: { x: 0.5, y: 0, z: 0 }
    }, target);

    assert.strictEqual(moved, true);
    assert.deepEqual(target.toArray(), [2.5, 1, 0.5]);
  });

  test("leaves the target alone when the ray never meets the drag plane", () => {
    const target = new THREE.Vector3(9, 9, 9);
    const ray = rayFrom([0, 1, 0], new THREE.Vector3(1, 0, 0));

    assert.strictEqual(placement("ground").follow(ray, null, {}, target), false);
    assert.deepEqual(target.toArray(), [9, 9, 9]);
  });

  test("rests the bottom of the bounds on the surface, their center above it", () => {
    const target = new THREE.Vector3();

    placement("ground").follow(rayFrom([0, 5, 0]), kSurface, {}, target);

    assert.deepEqual(target.toArray(), [3, 3, 3]);
  });

  test("slides on from the rest position once the surface is gone", () => {
    const drag = placement("ground");
    const target = new THREE.Vector3();
    drag.follow(rayFrom([0, 5, 0]), kSurface, {}, target);

    drag.follow(rayFrom([3, 10, 3]), null, {}, target);
    assert.deepEqual(target.toArray(), [3, 3, 3]);

    drag.follow(rayFrom([4, 10, 3]), null, {}, target);
    assert.deepEqual(target.toArray(), [4, 3, 3]);
  });

  test("lifts on the upright plane facing the eye and never rests", () => {
    const target = new THREE.Vector3();
    const ray = rayFrom([0.3, 4, 10], new THREE.Vector3(0, 0, -1));

    placement("vertical").follow(ray, kSurface, {}, target);

    assert.deepEqual(target.toArray(), [0, 5, 0]);
  });
});
