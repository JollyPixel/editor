// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { LoopRegion } from "#src/player/LoopRegion.ts";

describe("LoopRegion", () => {
  test("resolves the loop settings to a region inside a sound of 2 seconds", () => {
    for (const [title, loopStart, loopEnd, expected] of [
      ["inside the sound", 0.5, 1.5, [0.5, 1.5]],
      ["an end of 0 is the end of the sound", 0.5, 0, [0.5, 2]],
      ["an end past the sound stops at its end", 0.5, 3, [0.5, 2]],
      ["a start after the end loops the whole sound", 1.5, 1, [0, 2]],
      ["a start past the sound loops from its start", 3, 1, [0, 1]]
    ] as const) {
      const region = LoopRegion.resolve({ loop: true, loopStart, loopEnd }, 2);

      assert.deepEqual([region?.start, region?.end], expected, title);
    }
    assert.equal(LoopRegion.resolve({ loop: false, loopStart: 0, loopEnd: 1 }, 2), null);
  });
});
