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
import {
  mat4,
  quat,
  vec3
} from "#src/index.ts";
import { assertClose } from "./helpers/assertClose.ts";
import { samples } from "./helpers/samples.ts";

describe("mat4", () => {
  test("should multiply and invert like three.js, even when out aliases an operand", () => {
    for (const { matrices: [a, b] } of samples()) {
      const threeA = new Matrix4().fromArray(a);
      const product = threeA.clone().multiply(new Matrix4().fromArray(b)).toArray();
      const left = mat4.copy(mat4.create(), a);

      assertClose(mat4.multiply(left, left, b), product);
      assertClose(mat4.multiply(b, a, b), product);
      assertClose(mat4.invert(a, a), threeA.invert().toArray(), 1e-7);
    }
  });

  test("should invert a singular matrix to zeros", () => {
    const singular = mat4.compose(mat4.create(), [1, 2, 3], [0, 0, 0, 1], [1, 0, 1]);

    assert.ok(mat4.invert(singular, singular).every((value) => value === 0));
  });

  test("should compose and decompose mirrored scales like three.js", () => {
    for (const { vectors: [position, direction], quaternions: [rotation] } of samples()) {
      const scale = new Vector3(...direction).divideScalar(10);
      const expected = new Matrix4().compose(
        new Vector3(...position),
        new Quaternion(...rotation),
        scale
      );
      const matrix = mat4.compose(mat4.create(), position, rotation, scale.toArray());
      assertClose(matrix, expected.toArray());

      const actualParts = [vec3.create(), quat.create(), vec3.create()] as const;
      const expectedParts = [new Vector3(), new Quaternion(), new Vector3()] as const;
      mat4.decompose(matrix, ...actualParts);
      expected.decompose(...expectedParts);

      assertClose(
        actualParts.flat(),
        expectedParts.flatMap((part) => part.toArray()),
        1e-7
      );
    }
  });
});
