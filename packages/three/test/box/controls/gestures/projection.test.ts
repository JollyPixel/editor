// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { closestPointOnAxis } from "#src/box/controls/gestures/projection.ts";

// CONSTANTS
const kXAxis = new THREE.Vector3(1, 0, 0);

function rayFrom(
  origin: [number, number, number],
  direction: [number, number, number]
): THREE.Ray {
  return new THREE.Ray(
    new THREE.Vector3(...origin),
    new THREE.Vector3(...direction).normalize()
  );
}

describe("closestPointOnAxis", () => {
  test("follows the pointer along the axis, keeping the other components", () => {
    const target = new THREE.Vector3();

    for (const x of [0, 7]) {
      const projected = closestPointOnAxis(
        rayFrom([x, 5, 0], [0, -1, 0]),
        new THREE.Vector3(2, 3, 4),
        kXAxis,
        target
      );

      assert.equal(projected, true);
      assert.ok(Math.abs(target.x - x) < 1e-9);
      assert.equal(target.y, 3);
      assert.equal(target.z, 4);
    }
  });

  test("rejects a ray parallel to the axis, leaving the target untouched", () => {
    const target = new THREE.Vector3(42, 42, 42);
    const projected = closestPointOnAxis(
      rayFrom([0, 5, 0], [1, 0, 0]),
      new THREE.Vector3(2, 0, 0),
      kXAxis,
      target
    );

    assert.equal(projected, false);
    assert.deepEqual(target.toArray(), [42, 42, 42]);
  });

  test("accepts a ten degree angle but rejects a grazing ray, where it would diverge", () => {
    const angle = THREE.MathUtils.degToRad(10);
    function project(
      direction: [number, number, number]
    ): boolean {
      return closestPointOnAxis(
        rayFrom([0, 5, 0], direction),
        new THREE.Vector3(2, 0, 0),
        kXAxis,
        new THREE.Vector3()
      );
    }

    assert.equal(project([Math.cos(angle), Math.sin(angle), 0]), true);
    assert.equal(project([1, 0.02, 0]), false);
  });
});
