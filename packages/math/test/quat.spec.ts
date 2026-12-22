// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";
import {
  Euler,
  Matrix4,
  Quaternion,
  Vector3
} from "three";

// Import Internal Dependencies
import {
  quat,
  vec3,
  type Vec3
} from "#src/index.ts";
import {
  PROGRESS,
  ROTATION,
  VECTOR
} from "./helpers/arbitraries.ts";
import { assertClose } from "./helpers/assertClose.ts";
import {
  angleBetween,
  assertSameRotation
} from "./helpers/rotations.ts";

// CONSTANTS
const kAngle = fc.double({
  min: -Math.PI,
  max: Math.PI,
  noNaN: true
});
const kNearGimbal = fc
  .tuple(
    fc.constantFrom(-1, 1),
    fc.double({ min: 0, max: 1e-3, noNaN: true })
  )
  .map(([sign, offset]) => sign * ((Math.PI / 2) - offset));

function threeLookAt(
  eye: Vec3,
  target: Vec3,
  up: Vec3
) {
  const matrix = new Matrix4().lookAt(
    new Vector3(...eye),
    new Vector3(...target),
    new Vector3(...up)
  );

  return new Quaternion().setFromRotationMatrix(matrix).toArray();
}

describe("quat", () => {
  test("should multiply and invert like three.js, even when out aliases an operand", () => {
    fc.assert(
      fc.property(ROTATION, ROTATION, (a, b) => {
        const left = quat.copy(quat.create(), a);
        const right = quat.copy(quat.create(), b);
        const inverse = quat.copy(quat.create(), a);
        const product = new Quaternion(...a).multiply(new Quaternion(...b)).toArray();

        assertClose(quat.multiply(left, left, b), product);
        assertClose(quat.multiply(right, a, right), product);
        assertClose(
          quat.multiply(inverse, quat.invert(inverse, inverse), a),
          [0, 0, 0, 1]
        );
      })
    );
  });

  test("should invert a non-unit quaternion and keep a zero one", () => {
    assertClose(quat.invert(quat.create(), [0, 0, 0, 2]), [0, 0, 0, 0.5]);
    assertClose(quat.invert(quat.create(), [0, 0, 0, 0]), [0, 0, 0, 0]);
  });

  test("should slerp at constant speed along the shortest arc", () => {
    fc.assert(
      fc.property(ROTATION, ROTATION, PROGRESS, (a, b, alpha) => {
        const between = quat.copy(quat.create(), a);
        quat.slerp(between, between, b, alpha);
        const angle = angleBetween(a, b);

        assertClose([Math.hypot(...between)], [1]);
        assertClose(
          [angleBetween(a, between), angleBetween(between, b)],
          [alpha * angle, (1 - alpha) * angle],
          1e-6
        );
      })
    );
  });

  test("should slerp nearly equal rotations to a unit quaternion", () => {
    const nearIdentity = quat.loadEuler(quat.create(), {
      x: 1e-9,
      y: 0,
      z: 0
    });

    assertClose(
      quat.slerp(quat.create(), [0, 0, 0, 1], nearIdentity, 0.5),
      [0, 0, 0, 1]
    );
  });

  test("should load XYZ Euler angles like three.js and read back the same rotation", () => {
    fc.assert(
      fc.property(kAngle, fc.oneof(kAngle, kNearGimbal), kAngle, (x, y, z) => {
        const quaternion = quat.loadEuler(quat.create(), { x, y, z });
        const euler = quat.writeEuler({ x: 0, y: 0, z: 0 }, quaternion);

        assertClose(
          quaternion,
          new Quaternion().setFromEuler(new Euler(x, y, z, "XYZ")).toArray()
        );
        assertSameRotation(quat.loadEuler(quat.create(), euler), quaternion, 1e-3);
      })
    );
  });

  test("should put the whole rotation on x and y at gimbal lock", () => {
    const locked = quat.loadEuler(quat.create(), {
      x: 0.4,
      y: Math.PI / 2,
      z: 0.3
    });
    const { x, y, z } = quat.writeEuler({ x: 0, y: 0, z: 0 }, locked);

    assertClose([x, y, z], [0.7, Math.PI / 2, 0], 1e-7);
  });

  test("should look at a target like three.js", () => {
    fc.assert(
      fc.property(VECTOR, VECTOR, VECTOR, (eye, target, up) => {
        const view = vec3.subtract(vec3.create(), target, eye);
        fc.pre(vec3.squaredLength(vec3.cross(view, view, up)) > 0);

        assertSameRotation(
          quat.lookAt(quat.create(), eye, target, up),
          threeLookAt(eye, target, up)
        );
      })
    );
  });

  test("should fall back like three.js for a unit up in degenerate views", () => {
    const views: [eye: Vec3, target: Vec3, up: Vec3][] = [
      [[1, 2, 3], [1, 2, 3], [0, 1, 0]],
      [[0, 0, 0], [0, 5, 0], [0, 1, 0]],
      [[0, 0, 0], [0, 0, 5], [0, 0, 1]]
    ];
    for (const view of views) {
      assertClose(quat.lookAt(quat.create(), ...view), threeLookAt(...view));
    }
  });

  test("should face the target with a unit quaternion when up is zero or parallel", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          VECTOR,
          fc.constantFrom<Vec3>([0, 0, 1], [0, 0, -1], [0, 1, 0], [1, 0, 0])
        ),
        fc.integer({ min: -32, max: 32 }),
        (target, factor) => {
          fc.pre(vec3.squaredLength(target) > 0);
          const up = vec3.scale(vec3.create(), target, factor / 10);
          const orientation = quat.lookAt(quat.create(), [0, 0, 0], target, up);

          assertClose([Math.hypot(...orientation)], [1]);
          assertClose(
            vec3.transformQuat(vec3.create(), [0, 0, -1], orientation),
            vec3.normalize(target, target),
            1e-3
          );
        }
      )
    );
  });

  test("should keep a unit quaternion for a zero or tiny up", () => {
    for (const up of [[0, 0, 0], [1e-170, 0, 1e-170], [1e-9, 0, 1]] satisfies Vec3[]) {
      const orientation = quat.lookAt(quat.create(), [0, 0, 0], [0, 0, 5], up);

      assert.ok(Math.abs(Math.hypot(...orientation) - 1) < 1e-9, up.join());
    }
  });
});
