// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { castPointer } from "#src/index.ts";
import { createPointerTarget } from "../../fixtures/pointer.ts";

describe("castPointer", () => {
  test("casts from the camera through the pointer", () => {
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 0, 5);
    camera.updateMatrixWorld();

    const caster = castPointer(camera, createPointerTarget(200), {
      clientX: 100,
      clientY: 100
    });

    assert.deepEqual(caster?.ray.origin.toArray(), [0, 0, 5]);
    assert.ok(caster.ray.direction.distanceTo(new THREE.Vector3(0, 0, -1)) < 1e-9);
  });

  test("casts nothing from a canvas without an area", () => {
    const caster = castPointer(
      new THREE.PerspectiveCamera(),
      createPointerTarget(0),
      { clientX: 0, clientY: 0 }
    );

    assert.strictEqual(caster, null);
  });
});
