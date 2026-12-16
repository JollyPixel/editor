// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { ShadowFocus } from "../../../src/scene/environment/ShadowFocus.ts";

// CONSTANTS
const kRadius = 48;

function readFocus(
  focus: ShadowFocus,
  camera: THREE.Camera
): number[] {
  const point = new THREE.Vector3();
  focus.copyTo(point, camera);

  return point.toArray();
}

describe("ShadowFocus", () => {
  test("holds the center of bounds that fit the shadow frustum while the camera moves", () => {
    const camera = new THREE.PerspectiveCamera();
    const focus = new ShadowFocus(kRadius);

    focus.fit(new THREE.Box3(
      new THREE.Vector3(-16, 0, -18),
      new THREE.Vector3(13, 6, 19)
    ));
    assert.deepEqual(readFocus(focus, camera), [-1.5, 3, 0.5]);

    camera.position.set(120, 40, 100);
    camera.rotateY(1);
    assert.deepEqual(readFocus(focus, camera), [-1.5, 3, 0.5]);
  });

  test("follows the camera without bounds or when they outgrow the shadow frustum", () => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.z = 80;
    const focus = new ShadowFocus(kRadius);
    assert.deepEqual(readFocus(focus, camera), [0, 0, 56]);

    const bounds = new THREE.Box3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(94, 0, 0)
    );
    focus.fit(bounds);
    assert.deepEqual(readFocus(focus, camera), [47, 0, 0]);

    bounds.max.x = 95;
    focus.fit(bounds);
    assert.deepEqual(readFocus(focus, camera), [0, 0, 56]);

    focus.fit(null);
    assert.deepEqual(readFocus(focus, camera), [0, 0, 56]);
  });
});
