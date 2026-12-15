// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { TransformSnapping } from "#src/features/transform/snapping/TransformSnapping.ts";
import { TransformTool } from "#src/features/transform/TransformTool.ts";
import { VOXEL_MODEL_PREFERENCES } from "#src/preferences.ts";
import {
  animateTarget,
  buildTarget
} from "../../../fixtures/transformTargets.ts";

function setup() {
  const preferences = new Preferences();
  const tool = new TransformTool(buildTarget());

  return {
    preferences,
    tool,
    snapping: new TransformSnapping({ preferences, tool })
  };
}

describe("TransformSnapping", () => {
  test("snaps models to quarter units and 15 degrees by default", () => {
    assert.deepEqual(setup().snapping.steps, {
      to: "faces",
      move: 0.25,
      rotate: Math.PI / 12,
      size: 0.25,
      scale: 0.1
    });
  });

  test("keeps one state for modelling and one for posing, off at first", () => {
    const { snapping, tool, preferences } = setup();

    assert.equal(preferences.values(VOXEL_MODEL_PREFERENCES).snapAnimate, false);
    tool.use(animateTarget());
    snapping.toggle();
    tool.use(buildTarget());
    snapping.toggle();

    assert.equal(snapping.steps, null);
    const { snap, snapAnimate } = preferences.values(VOXEL_MODEL_PREFERENCES);
    assert.deepEqual({ snap, snapAnimate }, { snap: false, snapAnimate: true });
  });

  test("lists one step per mode the target edits", () => {
    const { snapping, tool } = setup();
    assert.deepEqual(
      snapping.settings,
      ["snapTo", "snapMove", "snapRotate", "snapSize", "snapScale"]
    );

    tool.use(animateTarget());
    assert.deepEqual(
      snapping.settings,
      ["snapTo", "snapMove", "snapRotate", "snapScale"]
    );
  });

  test("reports preference and target changes until released, not mode changes", () => {
    const { snapping, tool } = setup();
    let changes = 0;
    const release = snapping.subscribe(() => changes++);

    snapping.toggle();
    tool.mode = "size";
    tool.use(animateTarget());
    release();
    snapping.toggle();
    tool.use(buildTarget());

    assert.equal(changes, 2);
  });
});
