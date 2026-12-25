// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { ShadowTexelSnap } from "../../../src/scene/environment/ShadowTexelSnap.ts";

// CONSTANTS
const kEpsilon = 1e-6;
const kSunDirections = [
  new THREE.Vector3(10, 20, 10).normalize(),
  new THREE.Vector3(-0.62, 0.55, 0.56).normalize()
];
const kFocusPoints = [
  new THREE.Vector3(0.3, 4.1, -7.9),
  new THREE.Vector3(12.25, -3, 40.7),
  new THREE.Vector3(-55.5, 18.2, 3.33)
];

function shadowCameraAt(
  focus: THREE.Vector3,
  sunDirection: THREE.Vector3
): THREE.OrthographicCamera {
  const camera = new THREE.OrthographicCamera();
  camera.position.copy(focus).addScaledVector(sunDirection, 96);
  camera.lookAt(focus);
  camera.updateMatrixWorld();

  return camera;
}

describe("ShadowTexelSnap", () => {
  const snap = new ShadowTexelSnap(96, 2048);

  test("derives the texel size from the frustum and map sizes", () => {
    assert.equal(snap.texelSize, 0.046875);
  });

  test("moves a focus by half a texel diagonal at most, to a whole texel of the shadow map", () => {
    for (const sunDirection of kSunDirections) {
      const reference = shadowCameraAt(
        snap.apply(new THREE.Vector3(), sunDirection),
        sunDirection
      );

      for (const point of kFocusPoints) {
        const focus = snap.apply(point.clone(), sunDirection);
        assert.ok(focus.distanceTo(point) <= (snap.texelSize * Math.SQRT1_2) + kEpsilon);

        const offset = shadowCameraAt(focus, sunDirection).position
          .applyMatrix4(reference.matrixWorldInverse)
          .divideScalar(snap.texelSize);
        for (const texels of [offset.x, offset.y]) {
          assert.ok(Math.abs(texels - Math.round(texels)) < kEpsilon, `${texels}`);
        }

        assert.ok(snap.apply(focus.clone(), sunDirection).distanceTo(focus) < kEpsilon);
      }
    }
  });
});
