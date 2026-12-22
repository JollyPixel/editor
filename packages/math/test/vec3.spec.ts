// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Matrix4,
  Quaternion,
  Vector3
} from "three";

// Import Internal Dependencies
import { vec3 } from "#src/index.ts";
import { assertClose } from "./helpers/assertClose.ts";
import { samples } from "./helpers/samples.ts";

describe("vec3", () => {
  test("should match three.js, even when out aliases an operand", () => {
    for (const { vectors: [a, b], quaternions: [q], matrices: [m] } of samples()) {
      const threeA = new Vector3(...a);
      const threeB = new Vector3(...b);

      assertClose([vec3.dot(a, b)], [threeA.dot(threeB)]);
      const rotated = vec3.copy(vec3.create(), b);
      assertClose(
        vec3.transformQuat(rotated, rotated, q),
        threeB.clone().applyQuaternion(new Quaternion(...q)).toArray()
      );
      const projected = vec3.copy(vec3.create(), b);
      assertClose(
        vec3.transformMat4(projected, projected, m),
        threeB.clone().applyMatrix4(new Matrix4().fromArray(m)).toArray(),
        1e-7
      );
      assertClose(vec3.cross(a, a, b), threeA.cross(threeB).toArray());
    }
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
