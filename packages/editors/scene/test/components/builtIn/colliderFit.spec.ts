// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { ContentBounds } from "@jolly-pixel/editor.host/scene";
import {
  COLLIDER_SETTINGS_DEFAULTS,
  type SceneColliderSettings
} from "@jolly-pixel/physics/ecs";

// Import Internal Dependencies
import {
  colliderBounds,
  fitCollider,
  moveCollider
} from "../../../src/components/builtIn/colliderFit.ts";

// CONSTANTS
const kSphere: SceneColliderSettings = {
  ...COLLIDER_SETTINGS_DEFAULTS,
  shape: {
    type: "sphere",
    radius: 1
  }
};
const kCapsule: SceneColliderSettings = {
  ...COLLIDER_SETTINGS_DEFAULTS,
  shape: {
    type: "capsule",
    halfHeight: 1,
    radius: 0.5
  }
};
const kTallBox: ContentBounds = {
  min: { x: -0.5, y: 0, z: -1 },
  max: { x: 0.5, y: 3, z: 1 }
};

describe("fitCollider", () => {
  test("wraps a sphere and a capsule around the whole content box", () => {
    assert.deepEqual(fitCollider(kSphere, kTallBox), {
      ...kSphere,
      shape: { type: "sphere", radius: 1.5 },
      offset: { x: 0, y: 1.5, z: 0 }
    });
    assert.deepEqual(fitCollider(kCapsule, kTallBox), {
      ...kCapsule,
      shape: { type: "capsule", halfHeight: 0.5, radius: 1 },
      offset: { x: 0, y: 1.5, z: 0 }
    });
  });

  test("resizes a sphere from the dragged axis alone, so it can shrink", () => {
    const shrunk: ContentBounds = {
      min: { x: -1, y: -1, z: -1 },
      max: { x: 0.2, y: 1, z: 1 }
    };

    assert.deepEqual(fitCollider(kSphere, shrunk, "x").shape, {
      type: "sphere",
      radius: 0.6
    });
  });

  test("resizes a capsule height on y and its radius on x or z", () => {
    const bounds = colliderBounds(kCapsule);

    assert.deepEqual(
      fitCollider(kCapsule, { ...bounds, max: { ...bounds.max, y: 2.5 } }, "y").shape,
      { type: "capsule", halfHeight: 1.5, radius: 0.5 }
    );
    assert.deepEqual(
      fitCollider(kCapsule, { ...bounds, max: { ...bounds.max, z: 1.5 } }, "z").shape,
      { type: "capsule", halfHeight: 1, radius: 1 }
    );
  });
});

describe("moveCollider", () => {
  test("recenters the collider on the moved box and keeps its shape", () => {
    assert.deepEqual(moveCollider(kSphere, kTallBox), {
      ...kSphere,
      offset: { x: 0, y: 1.5, z: 0 }
    });
  });
});
