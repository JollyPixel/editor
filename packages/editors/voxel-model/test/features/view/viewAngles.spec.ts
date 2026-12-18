// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  VIEW_ANGLES,
  VIEW_ANGLE_NAMES,
  lookDirection,
  type ViewAngle
} from "#src/features/view/viewAngles.ts";

// CONSTANTS
const kTolerance = 0.02;

function assertDirection(
  angle: ViewAngle,
  expected: THREE.Vector3Like
): void {
  const actual = new THREE.Vector3().copy(lookDirection(angle));
  const distance = actual.distanceTo(new THREE.Vector3().copy(expected).normalize());

  assert.ok(distance < kTolerance, `${angle} looks along ${actual.toArray()}`);
}

describe("view angles", () => {
  test("look at the model from each side", () => {
    assertDirection("front", { x: 0, y: 0, z: -1 });
    assertDirection("back", { x: 0, y: 0, z: 1 });
    assertDirection("left", { x: 1, y: 0, z: 0 });
    assertDirection("right", { x: -1, y: 0, z: 0 });
    assertDirection("top", { x: 0, y: -1, z: 0 });
    assertDirection("bottom", { x: 0, y: 1, z: 0 });
    assertDirection("threeQuarter", { x: -1, y: -1, z: -1 });
  });

  test("every direction is a unit vector", () => {
    for (const angle of VIEW_ANGLE_NAMES) {
      const length = new THREE.Vector3().copy(lookDirection(angle)).length();

      assert.ok(Math.abs(length - 1) < 1e-9, `${angle} has length ${length}`);
    }
  });

  test("an orientation built with an up of +Y gives back the angle's yaw and pitch", () => {
    const up = new THREE.Vector3(0, 1, 0);
    const euler = new THREE.Euler(0, 0, 0, "YXZ");

    for (const angle of VIEW_ANGLE_NAMES) {
      const target = new THREE.Vector3().copy(lookDirection(angle));
      const quaternion = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().lookAt(new THREE.Vector3(), target, up)
      );
      euler.setFromQuaternion(quaternion);
      const { yaw, pitch } = VIEW_ANGLES[angle];

      assert.ok(Math.abs(euler.x - pitch) < 1e-6, `${angle} pitch ${euler.x}`);
      assert.ok(
        Math.abs(Math.sin(euler.y - yaw)) < 1e-6 && Math.cos(euler.y - yaw) > 0,
        `${angle} yaw ${euler.y}`
      );
    }
  });
});
