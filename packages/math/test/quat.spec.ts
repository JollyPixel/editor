// Import Node.js Dependencies
import { describe, test } from "node:test";

// Import Third-party Dependencies
import {
  Euler,
  Matrix4,
  Quaternion,
  Vector3
} from "three";

// Import Internal Dependencies
import {
  quat,
  type Vec3
} from "#src/index.ts";
import { assertClose } from "./helpers/assertClose.ts";
import { samples } from "./helpers/samples.ts";

describe("quat", () => {
  test("should multiply, invert and slerp like three.js, even when out aliases an operand", () => {
    for (const { quaternions: [a, b], alpha } of samples()) {
      const threeA = new Quaternion(...a);
      const threeB = new Quaternion(...b);
      const left = quat.copy(quat.create(), a);
      const right = quat.copy(quat.create(), b);
      const between = quat.copy(quat.create(), a);
      const product = threeA.clone().multiply(threeB).toArray();

      assertClose(quat.multiply(left, left, b), product);
      assertClose(quat.multiply(right, a, right), product);
      assertClose(
        quat.slerp(between, between, b, alpha),
        threeA.clone().slerp(threeB, alpha).toArray(),
        1e-7
      );
      assertClose(quat.invert(a, a), threeA.invert().toArray());
    }
  });

  test("should stay finite for a zero quaternion and nearly equal rotations", () => {
    const nearIdentity = quat.loadEuler(quat.create(), {
      x: 1e-9,
      y: 0,
      z: 0
    });

    assertClose(quat.invert(quat.create(), [0, 0, 0, 0]), [0, 0, 0, 0]);
    assertClose(
      quat.slerp(quat.create(), [0, 0, 0, 1], nearIdentity, 0.5),
      [0, 0, 0, 1]
    );
  });

  test("should convert XYZ Euler angles both ways like three.js, gimbal lock included", () => {
    const angles: Vec3[] = [
      [0.4, Math.PI / 2, 0.3],
      ...Array.from(samples(), ({ vectors }) => vectors[0])
    ];
    for (const [x, y, z] of angles) {
      const quaternion = quat.loadEuler(quat.create(), { x, y, z });
      const expected = new Quaternion().setFromEuler(new Euler(x, y, z, "XYZ"));
      const euler = quat.writeEuler({ x: 0, y: 0, z: 0 }, quaternion);
      const expectedEuler = new Euler().setFromQuaternion(expected, "XYZ");

      assertClose(quaternion, expected.toArray());
      assertClose(
        [euler.x, euler.y, euler.z],
        [expectedEuler.x, expectedEuler.y, expectedEuler.z],
        1e-7
      );
    }
  });

  test("should look at a target like three.js, degenerate views included", () => {
    const views: [eye: Vec3, target: Vec3, up: Vec3][] = [
      [[1, 2, 3], [1, 2, 3], [0, 1, 0]],
      [[0, 0, 0], [0, 5, 0], [0, 1, 0]],
      [[0, 0, 0], [0, 0, 5], [0, 0, 1]],
      ...Array.from(samples(), ({ vectors }) => vectors)
    ];
    for (const [eye, target, up] of views) {
      const expected = new Matrix4().lookAt(
        new Vector3(...eye),
        new Vector3(...target),
        new Vector3(...up)
      );

      assertClose(
        quat.lookAt(quat.create(), eye, target, up),
        new Quaternion().setFromRotationMatrix(expected).toArray()
      );
    }
  });
});
