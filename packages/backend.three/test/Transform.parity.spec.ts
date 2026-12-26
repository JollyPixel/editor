// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  Transform,
  type QuaternionLike,
  type Vector3Like
} from "@jolly-pixel/ecs";

function assertOrientation(
  transform: Transform,
  expected: Readonly<QuaternionLike>,
  message?: string
): void {
  const actual = new THREE.Quaternion().copy(transform.global.orientation);
  const reference = new THREE.Quaternion().copy(expected);
  assert.ok(
    Math.abs(actual.length() - 1) < 1e-6 &&
    Math.abs(actual.dot(reference)) > 1 - 1e-6,
    `${message ?? "orientation"}: ${actual.toArray()} instead of ${reference.toArray()}`
  );
}

function transformAt(
  position: Readonly<Vector3Like>
): Transform {
  const transform = new Transform();
  transform.local.position = position;

  return transform;
}

function createChild(
  scaleX = 1
): Transform {
  const parent = transformAt({ x: 2, y: -1, z: 4 });
  parent.local.eulerAngles = new THREE.Euler(0.3, 1.1, 0);
  parent.local.scale = { x: scaleX, y: 1, z: 1 };

  return transformAt({ x: 1, y: 2, z: 3 }).attach(parent);
}

describe("Transform three.js parity", () => {
  test("should apply euler angles like the matching quaternion", () => {
    const transform = new Transform();
    const euler = new THREE.Euler(0.1, 0.2, 0.3);
    transform.local.rotateEulerAngles(euler);
    assertOrientation(transform, new THREE.Quaternion().setFromEuler(euler));

    const child = createChild();
    const before = new THREE.Quaternion().copy(child.global.orientation);
    child.global.rotateEulerAngles(euler);
    assertOrientation(child, before.premultiply(new THREE.Quaternion().setFromEuler(euler)));
  });

  test("should keep a global matrix it was given, whatever its parent", () => {
    for (const [name, transform, scale] of [
      ["moved parent", createChild(), new THREE.Vector3(1, 1, 1)],
      ["mirrored parent", createChild(-1), new THREE.Vector3(1, 1, 1)],
      ["non-uniform scale", new Transform(), new THREE.Vector3(2, 1, 0.5)]
    ] as const) {
      const orientation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, -0.6, 0.4));
      const { elements } = new THREE.Matrix4().compose(
        new THREE.Vector3(-3, 4, 8),
        orientation,
        scale
      );
      transform.global.matrix = elements;
      const actual = transform.global.matrix;

      assert.ok(
        elements.every((value, index) => Math.abs(value - actual[index]) < 1e-6),
        `${name}: expected ${actual} to match ${elements}`
      );
      assertOrientation(transform, orientation, name);
    }
  });

  test("should read a mirrored global orientation like three.js", () => {
    const transform = createChild(-1);
    const orientation = new THREE.Quaternion();
    new THREE.Matrix4()
      .fromArray(transform.global.matrix)
      .decompose(new THREE.Vector3(), orientation, new THREE.Vector3());

    assertOrientation(transform, orientation);
  });

  test("should look at degenerate targets like three.js", () => {
    const position = new THREE.Vector3(1, 2, 3);
    for (const [name, target, up] of [
      ["its own position", [1, 2, 3], [0, 0, 1]],
      ["a point along its up axis", [1, 7, 3], [0, 1, 0]],
      ["a point along a +Z up axis", [1, 2, 9], [0, 0, 1]]
    ] as const) {
      const transform = transformAt(position);
      const [targetVector, upVector] = [target, up].map((values) => new THREE.Vector3(...values));
      transform.lookAt(targetVector, upVector);

      assertOrientation(
        transform,
        new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().lookAt(position, targetVector, upVector)
        ),
        name
      );
    }
  });
});
