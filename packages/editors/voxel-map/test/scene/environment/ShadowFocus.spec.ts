// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { ShadowFocus } from "../../../src/scene/environment/ShadowFocus.ts";

describe("ShadowFocus", () => {
  test("holds the center of bounds that fit the shadow frustum, else follows the camera", () => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.z = 80;
    const focus = new ShadowFocus(48);
    const point = new THREE.Vector3();
    const cases: [THREE.Box3 | null, number[]][] = [
      [new THREE.Box3(new THREE.Vector3(-16, 0, -18), new THREE.Vector3(13, 6, 19)), [-1.5, 3, 0.5]],
      [new THREE.Box3(new THREE.Vector3(), new THREE.Vector3(94, 0, 0)), [47, 0, 0]],
      [new THREE.Box3(new THREE.Vector3(), new THREE.Vector3(95, 0, 0)), [0, 0, 56]],
      [null, [0, 0, 56]]
    ];
    focus.copyTo(point, camera);
    assert.deepEqual(point.toArray(), [0, 0, 56]);

    for (const [bounds, expected] of cases) {
      focus.fit(bounds);
      focus.copyTo(point, camera);
      assert.deepEqual(point.toArray(), expected);
    }

    focus.fit(cases[0][0]);
    camera.position.set(120, 40, 100);
    camera.rotateY(1);
    focus.copyTo(point, camera);
    assert.deepEqual(point.toArray(), cases[0][1]);
  });
});
