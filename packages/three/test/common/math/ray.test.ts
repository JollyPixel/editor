// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  intersectGround,
  pickBox,
  pickPoint
} from "#src/common/math/ray.ts";

// CONSTANTS
const kDown = new THREE.Vector3(0, -1, 0);

function rayFrom(
  origin: THREE.Vector3Tuple,
  direction: THREE.Vector3Like = kDown
): THREE.Ray {
  return new THREE.Ray(
    new THREE.Vector3(...origin),
    new THREE.Vector3().copy(direction).normalize()
  );
}

function box(
  center: THREE.Vector3Tuple,
  half = 0.5
): THREE.Box3 {
  return new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(...center),
    new THREE.Vector3(half * 2, half * 2, half * 2)
  );
}

describe("intersectGround", () => {
  test("meets the y = 0 plane at its distance from the ray origin", () => {
    const hit = intersectGround(rayFrom([2, 4, -1]));

    assert.deepEqual(hit?.point.toArray(), [2, 0, -1]);
    assert.strictEqual(hit?.distance, 4);
  });

  test("meets a plane at another height without moving the default one", () => {
    const ray = rayFrom([2, 4, -1]);

    assert.deepEqual(intersectGround(ray, { height: 1.5 })?.point.toArray(), [2, 1.5, -1]);
    assert.strictEqual(intersectGround(ray, { height: 1.5, maxDistance: 2 }), null);
    assert.deepEqual(intersectGround(ray)?.point.toArray(), [2, 0, -1]);
  });

  test("misses the ground past maxDistance, outside the square, or looking up", () => {
    assert.strictEqual(intersectGround(rayFrom([0, 4, 0]), { maxDistance: 3 }), null);
    assert.strictEqual(intersectGround(rayFrom([5, 4, 0]), { halfSize: 4 }), null);
    assert.strictEqual(intersectGround(rayFrom([0, 4, 0], { x: 0, y: 1, z: 0 })), null);
  });
});

describe("pickBox", () => {
  test("picks the box the ray enters first", () => {
    const boxes = [box([0, 0, 0]), box([0, 3, 0]), box([5, 3, 0])];

    assert.strictEqual(pickBox(rayFrom([0, 10, 0]), boxes), 1);
  });

  test("passes through a box around the ray origin", () => {
    const boxes = [box([0, 0, 0]), box([0, 10, 0])];

    assert.strictEqual(pickBox(rayFrom([0, 10, 0]), boxes), 0);
    assert.strictEqual(pickBox(rayFrom([3, 10, 0]), boxes), null);
  });
});

describe("pickPoint", () => {
  test("picks the closest point to the ray origin within the radius of the ray", () => {
    const points = [
      { x: 0.1, y: 0, z: 0 },
      { x: 0, y: 5, z: 0.2 },
      { x: 0, y: 8, z: 1 }
    ];

    assert.strictEqual(pickPoint(rayFrom([0, 10, 0]), points, 0.25), 1);
    assert.strictEqual(pickPoint(rayFrom([3, 10, 0]), points, 0.25), null);
  });
});
