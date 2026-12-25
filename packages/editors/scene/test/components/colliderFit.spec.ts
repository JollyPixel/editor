// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  COLLIDER_SETTINGS_DEFAULTS,
  type SceneColliderSettings
} from "@jolly-pixel/physics/ecs";

// Import Internal Dependencies
import {
  colliderBounds,
  fitCollider,
  moveCollider
} from "#src/components/builtIn/colliderFit.ts";
import { at } from "../helpers/levels.ts";

function collider(
  shape: SceneColliderSettings["shape"],
  offset = at(0)
): SceneColliderSettings {
  return { ...COLLIDER_SETTINGS_DEFAULTS, shape, offset };
}

// CONSTANTS
const kSphere = collider({ type: "sphere", radius: 1 });
const kCapsule = collider({ type: "capsule", halfHeight: 1, radius: 0.5 });
const kTallBox = { min: at(-0.5, 0, -1), max: at(0.5, 3, 1) };

describe("colliderFit", () => {
  test("wraps a sphere and a capsule around the whole content box", () => {
    assert.deepEqual(
      fitCollider(kSphere, kTallBox),
      collider({ type: "sphere", radius: 1.5 }, at(0, 1.5))
    );
    assert.deepEqual(
      fitCollider(kCapsule, kTallBox),
      collider({ type: "capsule", halfHeight: 0.5, radius: 1 }, at(0, 1.5))
    );
  });

  test("resizes a sphere from the dragged axis alone, a capsule's height on y and its radius on z", () => {
    const { min, max } = colliderBounds(kCapsule);
    const shrunk = { min: at(-1, -1, -1), max: at(0.2, 1, 1) };

    assert.deepEqual(fitCollider(kSphere, shrunk, "x").shape, { type: "sphere", radius: 0.6 });
    assert.deepEqual(
      fitCollider(kCapsule, { min, max: { ...max, y: 2.5 } }, "y").shape,
      { type: "capsule", halfHeight: 1.5, radius: 0.5 }
    );
    assert.deepEqual(
      fitCollider(kCapsule, { min, max: { ...max, z: 1.5 } }, "z").shape,
      { type: "capsule", halfHeight: 1, radius: 1 }
    );
  });

  test("recenters the collider on the moved box and keeps its shape", () => {
    assert.deepEqual(moveCollider(kSphere, kTallBox), collider(kSphere.shape, at(0, 1.5)));
  });

  test("bounds each shape around its offset", () => {
    for (const [shape, half] of [
      [{ type: "box", halfExtents: at(1, 2, 3) }, [1, 2, 3]],
      [kSphere.shape, [1, 1, 1]],
      [kCapsule.shape, [0.5, 1.5, 0.5]]
    ] as const) {
      const [x, y, z] = half;

      assert.deepEqual(colliderBounds(collider(shape, at(4))), {
        min: at(4 - x, -y, -z),
        max: at(4 + x, y, z)
      }, shape.type);
    }
  });
});
