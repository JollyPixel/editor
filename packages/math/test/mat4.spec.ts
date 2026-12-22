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
import {
  mat4,
  quat,
  vec3
} from "#src/index.ts";
import {
  MATRIX,
  ROTATION,
  SCALE,
  VECTOR
} from "./helpers/arbitraries.ts";
import { assertClose } from "./helpers/assertClose.ts";

describe("mat4", () => {
  test("should multiply and invert like three.js, even when out aliases an operand", () => {
    fc.assert(
      fc.property(MATRIX, MATRIX, (a, b) => {
        const threeA = new Matrix4().fromArray(a);
        const product = threeA.clone().multiply(new Matrix4().fromArray(b)).toArray();
        const left = mat4.copy(mat4.create(), a);
        const right = mat4.copy(mat4.create(), b);
        const inverse = mat4.copy(mat4.create(), a);

        assertClose(mat4.multiply(left, left, b), product);
        assertClose(mat4.multiply(right, a, right), product);
        assertClose(mat4.invert(inverse, inverse), threeA.clone().invert().toArray());
      })
    );
  });

  test("should invert a singular matrix to zeros", () => {
    const singular = mat4.compose(mat4.create(), [1, 2, 3], [0, 0, 0, 1], [1, 0, 1]);

    assert.ok(mat4.invert(singular, singular).every((value) => value === 0));
  });

  test("should compose like three.js and rebuild the matrix it decomposes", () => {
    fc.assert(
      fc.property(VECTOR, ROTATION, SCALE, (position, rotation, scale) => {
        const matrix = mat4.compose(mat4.create(), position, rotation, scale);
        const parts = [vec3.create(), quat.create(), vec3.create()] as const;
        mat4.decompose(matrix, ...parts);
        const mirrored = scale[0] * scale[1] * scale[2] < 0;

        assertClose(
          matrix,
          new Matrix4().compose(
            new Vector3(...position),
            new Quaternion(...rotation),
            new Vector3(...scale)
          ).toArray()
        );
        assertClose(mat4.compose(mat4.create(), ...parts), matrix, 1e-7);
        assertClose(
          parts[2],
          [mirrored ? -Math.abs(scale[0]) : Math.abs(scale[0]), Math.abs(scale[1]), Math.abs(scale[2])]
        );
      })
    );
  });

  test("should decompose a flattened matrix to the identity rotation and its real scale", () => {
    fc.assert(
      fc.property(VECTOR, ROTATION, VECTOR, fc.nat(2), (position, rotation, scale, axis) => {
        scale[axis] = 0;
        const matrix = mat4.compose(mat4.create(), position, rotation, scale);
        const parts = [vec3.create(), quat.create(), vec3.create()] as const;
        mat4.decompose(matrix, ...parts);

        assertClose(parts[0], position);
        assert.deepEqual(parts[1], [0, 0, 0, 1]);
        assertClose(parts[2].map(Math.abs), scale.map(Math.abs));
      })
    );
  });
});
