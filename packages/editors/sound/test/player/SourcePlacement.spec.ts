// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SourcePlacement,
  type SourceMotion
} from "#src/player/spatial/SourcePlacement.ts";

// CONSTANTS
const kReach = 10;

function rounded(
  value: number
): number {
  return Math.round(value * 1e6) / 1e6 + 0;
}

describe("SourcePlacement", () => {
  test("moves the sound from its dot along each motion", () => {
    for (const [title, motion, z, progress, expected] of [
      ["stays on the dot when still", "still", -2, 0.5, [0, -2]],
      ["circles the listener at the dot's distance", "orbit", -2, 0.25, [2, 0]],
      ["starts a fly-by on the listener's left, at the reach", "flyby", -2, 0, [-10, -2]],
      ["passes through the dot halfway through a fly-by", "flyby", -2, 0.5, [0, -2]],
      ["starts an approach at the reach, toward the dot", "approach", -2, 0, [0, -10]],
      ["ends an approach on the dot", "approach", -2, 1, [0, -2]],
      ["approaches a dot past the reach from the dot", "approach", -20, 0, [0, -20]],
      ["approaches from straight ahead with the dot on the listener", "approach", 0, 0.5, [0, -5]]
    ] as [string, SourceMotion, number, number, number[]][]) {
      const point = new SourcePlacement({ x: 0, z, motion }).pointAt(progress, kReach);

      assert.deepEqual([rounded(point.x), rounded(point.z)], expected, title);
    }
  });
});
