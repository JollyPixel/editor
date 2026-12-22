// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  eulerRoundTrips,
  eulerToQuaternion,
  quaternionToEuler,
  type EulerAngles
} from "../../../src/controls/math/euler.ts";
import type { QuatLike } from "../../../src/controls/math/types.ts";

// CONSTANTS
const kComponent = fc.double({
  min: -1,
  max: 1,
  noNaN: true
});
const kUnitQuaternion: fc.Arbitrary<QuatLike> = fc
  .tuple(kComponent, kComponent, kComponent, kComponent)
  .filter(([x, y, z, w]) => Math.hypot(x, y, z, w) > 0.1)
  .map(([x, y, z, w]) => {
    const length = Math.hypot(x, y, z, w);

    return {
      x: x / length,
      y: y / length,
      z: z / length,
      w: w / length
    };
  });
const kAngle = fc.double({
  min: -Math.PI,
  max: Math.PI,
  noNaN: true
});
const kNearGimbal: fc.Arbitrary<EulerAngles> = fc.record({
  x: kAngle,
  y: fc
    .tuple(fc.constantFrom(-1, 1), fc.double({ min: 0, max: 1e-3, noNaN: true }))
    .map(([sign, offset]) => sign * ((Math.PI / 2) - offset)),
  z: kAngle
});

describe("euler properties", () => {
  test("euler angles read from a quaternion rebuild the same rotation", () => {
    fc.assert(
      fc.property(kUnitQuaternion, (quaternion) => {
        assert.ok(eulerRoundTrips(quaternionToEuler(quaternion), quaternion));
      })
    );
  });

  test("the same holds at and around gimbal lock", () => {
    fc.assert(
      fc.property(kNearGimbal, (euler) => {
        const quaternion = eulerToQuaternion(euler);

        assert.ok(eulerRoundTrips(quaternionToEuler(quaternion), quaternion));
      })
    );
  });

  test("angles read from a quaternion are finite and in their canonical ranges", () => {
    fc.assert(
      fc.property(kUnitQuaternion, (quaternion) => {
        const { x, y, z } = quaternionToEuler(quaternion);

        assert.ok(Math.abs(x) <= Math.PI && Math.abs(z) <= Math.PI);
        assert.ok(Math.abs(y) <= Math.PI / 2);
      })
    );
  });

  test("any euler angles give a unit quaternion", () => {
    fc.assert(
      fc.property(fc.record({ x: kAngle, y: kAngle, z: kAngle }), (euler) => {
        const { x, y, z, w } = eulerToQuaternion(euler);

        assert.ok(Math.abs(Math.hypot(x, y, z, w) - 1) < 1e-12);
      })
    );
  });

  test("canonical angles away from gimbal lock come back unchanged", () => {
    fc.assert(
      fc.property(
        kAngle,
        fc.double({ min: -1.5, max: 1.5, noNaN: true }),
        kAngle,
        (x, y, z) => {
          fc.pre(Math.abs(x) < Math.PI - 1e-6 && Math.abs(z) < Math.PI - 1e-6);
          const back = quaternionToEuler(eulerToQuaternion({ x, y, z }));

          assert.ok(Math.abs(back.x - x) < 1e-6, `x ${back.x} != ${x}`);
          assert.ok(Math.abs(back.y - y) < 1e-6, `y ${back.y} != ${y}`);
          assert.ok(Math.abs(back.z - z) < 1e-6, `z ${back.z} != ${z}`);
        }
      )
    );
  });
});
