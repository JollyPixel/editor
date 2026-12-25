// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ClipTimeline } from "#src/model/values/ClipTimeline.ts";
import { FrameRate } from "#src/model/values/FrameRate.ts";
import { TrackMap } from "#src/model/values/TrackMap.ts";

describe("FrameRate", () => {
  test("accepts only frame rates that fall on whole ticks", () => {
    for (const fps of [12, 24, 25, 30, 48, 60]) {
      assert.equal(FrameRate.isValid(fps), true, String(fps));
    }
    for (const fps of [7, 0, -24, 1.5]) {
      assert.equal(FrameRate.isValid(fps), false, String(fps));
      assert.throws(() => new FrameRate(fps), RangeError, String(fps));
    }
  });

  test("converts between frames and ticks", () => {
    assert.equal(new FrameRate(24).toTick(12), 12000);
    assert.equal(new FrameRate(30).toFrame(12000), 15);
    assert.equal(new FrameRate(24).frameAt(12499), 12);
    assert.equal(new FrameRate(12).snap(1499), 2000);
    assert.equal(new FrameRate(12).snap(999), 0);
  });
});

test("ClipTimeline wraps a loop and holds a one-shot at its ends", () => {
  const looped = new ClipTimeline({ length: 100, fps: 24, loop: true });
  const once = looped.with({ loop: false });

  assert.deepEqual([250, -10].map((elapsed) => looped.tickAt(elapsed)), [50, 90]);
  assert.deepEqual([250, -10].map((elapsed) => once.tickAt(elapsed)), [100, 0]);
});

test("TrackMap is immutable, and refuses a path another entry holds when built or mapped", () => {
  const map = new TrackMap([{ path: "Body/Arm" }, { path: "Body/Leg" }]);

  assert.equal(map.without("body/arm").size, 1);
  assert.equal(map.size, 2);
  assert.throws(() => new TrackMap([{ path: "Body/Arm" }, { path: "body/arm" }]), RangeError);
  assert.throws(() => map.map(() => {
    return { path: "Torso" };
  }), RangeError);
});
