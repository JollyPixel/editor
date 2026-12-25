// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PadScale } from "#src/panes/spatial/PadScale.ts";

describe("PadScale", () => {
  test("puts the pad edge on the decade that covers a distance, from 10 units", () => {
    for (const [distance, extent] of [[0, 10], [3, 10], [18, 100], [100, 100], [150, 1_000]]) {
      assert.equal(PadScale.covering(distance).extent, extent, `${distance} units`);
    }
  });

  test("spreads distances from the listener at the centre to the edge on the rim", () => {
    const scale = new PadScale(99);

    assert.deepEqual([0, 9, 99].map((distance) => scale.radius(distance)), [0, 0.5, 1]);
  });

  test("maps a pad point back to the world along the same direction", () => {
    const scale = new PadScale(99);
    const { x, z } = scale.toWorld({ x: 0, z: -0.5 });

    assert.deepEqual([x + 0, Math.round(z * 1e9) / 1e9], [0, -9]);
    assert.deepEqual(scale.toWorld({ x: 0, z: 0 }), { x: 0, z: 0 });
  });
});
