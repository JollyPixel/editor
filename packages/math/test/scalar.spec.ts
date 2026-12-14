// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { lerp } from "#src/index.ts";

describe("lerp", () => {
  test("should reach a at 0, b at 1 and extrapolate past them", () => {
    assert.deepEqual(
      [-1, 0, 0.25, 1, 2].map((alpha) => lerp(2, 6, alpha)),
      [-2, 2, 3, 6, 10]
    );
  });
});
