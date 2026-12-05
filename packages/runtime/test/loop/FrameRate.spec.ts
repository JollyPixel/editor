// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import { FrameRate } from "../../src/loop/FrameRate.ts";

describe("FrameRate", () => {
  test("adaptive and display render without a cap", () => {
    assert.equal(FrameRate.adaptive().mode, "adaptive");
    assert.equal(FrameRate.adaptive().maxFps, Infinity);
    assert.equal(FrameRate.display().mode, "display");
    assert.equal(FrameRate.display().maxFps, Infinity);
  });

  test("capped keeps its cap", () => {
    const frameRate = FrameRate.capped(90);

    assert.equal(frameRate.mode, "capped");
    assert.equal(frameRate.maxFps, 90);
    assert.ok(Object.isFrozen(frameRate));
  });

  test("capped rejects a cap that is not a finite number above 0", () => {
    for (const maxFps of [0, -30, Infinity, Number.NaN]) {
      assert.throws(() => FrameRate.capped(maxFps), RangeError);
    }
  });
});
