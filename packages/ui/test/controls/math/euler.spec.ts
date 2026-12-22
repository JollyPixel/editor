// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  eulerRoundTrips,
  eulerToQuaternion,
  quaternionToEuler
} from "../../../src/controls/math/euler.ts";
import type { QuatLike } from "../../../src/controls/math/types.ts";

// CONSTANTS
const kDeg = Math.PI / 180;

function quatClose(
  a: QuatLike,
  b: QuatLike,
  epsilon = 1e-9
): boolean {
  const dot = (a.x * b.x) + (a.y * b.y) + (a.z * b.z) + (a.w * b.w);

  return Math.abs(Math.abs(dot) - 1) < epsilon;
}

describe("Math.euler", () => {
  test("identity converts both ways", () => {
    const euler = quaternionToEuler({
      x: 0,
      y: 0,
      z: 0,
      w: 1
    });

    assert.equal(euler.x + 0, 0);
    assert.equal(euler.y + 0, 0);
    assert.equal(euler.z + 0, 0);
    assert.ok(quatClose(
      eulerToQuaternion(euler),
      { x: 0, y: 0, z: 0, w: 1 }
    ));
  });

  test("collapses Z at the gimbal pole itself", () => {
    const euler = quaternionToEuler(
      eulerToQuaternion({ x: 0, y: 90 * kDeg, z: 40 * kDeg })
    );

    assert.equal(euler.z, 0);
    assert.ok(Math.abs(euler.y - (90 * kDeg)) < 1e-6);
  });

  test("eulerRoundTrips ignores quaternion double cover, q and -q are the same rotation", () => {
    const draft = { x: 12 * kDeg, y: 8 * kDeg, z: 3 * kDeg };
    const target = eulerToQuaternion(draft);
    const negated: QuatLike = {
      x: -target.x,
      y: -target.y,
      z: -target.z,
      w: -target.w
    };

    assert.ok(eulerRoundTrips(draft, negated));
  });

  test("eulerRoundTrips rejects a draft the incoming value no longer matches", () => {
    const draft = { x: 12 * kDeg, y: 8 * kDeg, z: 3 * kDeg };
    const unrelated = eulerToQuaternion({ x: 60 * kDeg, y: -20 * kDeg, z: 0 });

    assert.equal(eulerRoundTrips(draft, unrelated), false);
  });
});
