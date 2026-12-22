// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";
import {
  Matrix4,
  Quaternion,
  Vector3
} from "three";

// Import Internal Dependencies
import { vec3 } from "#src/index.ts";
import {
  MATRIX,
  ROTATION,
  VECTOR
} from "./helpers/arbitraries.ts";
import { assertClose } from "./helpers/assertClose.ts";

describe("vec3", () => {
  test("should multiply and rotate like three.js, even when out aliases an operand", () => {
    fc.assert(
      fc.property(VECTOR, VECTOR, ROTATION, (a, b, q) => {
        const threeA = new Vector3(...a);
        const threeB = new Vector3(...b);
        const crossed = vec3.copy(vec3.create(), a);
        const rotated = vec3.copy(vec3.create(), b);

        assertClose([vec3.dot(a, b)], [threeA.dot(threeB)]);
        assertClose(
          vec3.cross(crossed, crossed, b),
          threeA.clone().cross(threeB).toArray()
        );
        assertClose(
          vec3.transformQuat(rotated, rotated, q),
          threeB.clone().applyQuaternion(new Quaternion(...q)).toArray()
        );
      })
    );
  });

  test("should transform by a matrix like three.js, perspective included", () => {
    fc.assert(
      fc.property(VECTOR, MATRIX, (a, m) => {
        fc.pre((m[3] * a[0]) + (m[7] * a[1]) + (m[11] * a[2]) + m[15] !== 0);
        const projected = vec3.copy(vec3.create(), a);

        assertClose(
          vec3.transformMat4(projected, projected, m),
          new Vector3(...a).applyMatrix4(new Matrix4().fromArray(m)).toArray()
        );
      })
    );
  });

  test("should stay finite when w or the length is zero", () => {
    assert.deepEqual(
      vec3.transformMat4(vec3.create(), [1, 1, 1], [
        1, 0, 0, 0,
        0, 1, 0, 0,
        0, 0, 1, 0,
        2, 3, 4, 0
      ]),
      [3, 4, 5]
    );
    assert.deepEqual(vec3.normalize(vec3.create(), [0, 0, 0]), [0, 0, 0]);
  });
});
