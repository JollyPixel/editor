// Import Node.js Dependencies
import assert from "node:assert/strict";
import { test } from "node:test";

// Import Internal Dependencies
import { sizeFromDelta } from "../src/index.ts";

test("sizeFromDelta follows the pointer from the anchored edge, within both bounds", () => {
  for (
    const [current, fromStart, expected] of [
      [150, true, 250],
      [50, false, 250],
      [-100, true, 120],
      [500, true, 280]
    ] as const
  ) {
    assert.equal(
      sizeFromDelta({ initialSize: 200, startDrag: 100, current, fromStart, min: 120, max: 280 }),
      expected,
      `current=${current} fromStart=${fromStart}`
    );
  }
});
