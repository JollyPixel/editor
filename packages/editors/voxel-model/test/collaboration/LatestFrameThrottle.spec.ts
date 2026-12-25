// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { LatestFrameThrottle } from "#src/collaboration/LatestFrameThrottle.ts";

test("LatestFrameThrottle sends the first frame, then the latest per interval, none once cancelled", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  const sent: number[] = [];
  const throttle = new LatestFrameThrottle<number>(50, (frame) => sent.push(frame));

  throttle.push(1);
  throttle.push(2);
  throttle.push(3);
  assert.deepEqual(sent, [1]);
  t.mock.timers.tick(50);
  assert.deepEqual(sent, [1, 3]);

  throttle.push(4);
  throttle.cancel();
  t.mock.timers.tick(50);
  assert.deepEqual(sent, [1, 3]);
  throttle.push(5);
  throttle.push(6);
  throttle.cancel();
  throttle.push(7);
  assert.deepEqual(sent, [1, 3, 5, 7]);
});
