// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { COLLIDER_SETTINGS_DEFAULTS } from "@jolly-pixel/physics/ecs";

// Import Internal Dependencies
import { ColliderFill } from "../../../src/components/physics/ColliderFill.ts";

// CONSTANTS
const kBox = {
  ...COLLIDER_SETTINGS_DEFAULTS,
  shape: {
    type: "box" as const,
    halfExtents: { x: 0.5, y: 0.5, z: 0.5 }
  },
  offset: { x: 0, y: 1, z: 0 }
};

function fillBounds(
  fill: ColliderFill
): THREE.Box3 {
  fill.updateMatrixWorld(true);

  return new THREE.Box3().setFromObject(fill);
}

describe("ColliderFill", () => {
  it("fills the collider at the size and offset the body gets, moved by the origin", () => {
    const fill = new ColliderFill();

    fill.draw(kBox, { x: 2, y: 1, z: 1 }, { x: 3, y: 0, z: 0 });

    const bounds = fillBounds(fill);
    assert.deepEqual(bounds.min.toArray(), [2, 0.5, -0.5]);
    assert.deepEqual(bounds.max.toArray(), [4, 1.5, 0.5]);
  });

  it("keeps its geometry until the scaled shape changes", () => {
    const fill = new ColliderFill();
    fill.draw(kBox, { x: 1, y: 1, z: 1 }, { x: 0, y: 0, z: 0 });
    const drawn = fill.geometry;

    fill.draw(kBox, { x: 1, y: 1, z: 1 }, { x: 5, y: 0, z: 0 });
    assert.strictEqual(fill.geometry, drawn);

    fill.draw(kBox, { x: 2, y: 1, z: 1 }, { x: 5, y: 0, z: 0 });
    assert.notStrictEqual(fill.geometry, drawn);
  });

  it("is never hit by a raycast", () => {
    const fill = new ColliderFill();
    fill.draw(kBox, { x: 1, y: 1, z: 1 }, { x: 0, y: 0, z: 0 });
    fill.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(0, 10, 0),
      new THREE.Vector3(0, -1, 0)
    );

    assert.deepEqual(raycaster.intersectObject(fill), []);
  });
});
