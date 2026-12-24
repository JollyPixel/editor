// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ViewDistance } from "../../../src/view/options/index.ts";

describe("ViewDistance", () => {
  it("is unlimited by default, else a radius in chunks", () => {
    const unlimited = new ViewDistance();
    assert.equal(unlimited.chunks, Infinity);
    assert.equal(unlimited.unlimited, true);
    assert.equal(unlimited.admits(1e9, 1e9, 1e9, 16), true);
    const { chunks, shape, hysteresis } = ViewDistance.from(2);
    assert.deepEqual([chunks, shape, hysteresis], [2, "xz", 1]);
  });

  it("compares by value and passes through from()", () => {
    const distance = new ViewDistance({ chunks: 3 });
    assert.equal(ViewDistance.from(distance), distance);
    assert.equal(distance.equals(new ViewDistance({ chunks: 3 })), true);
    for (const change of [{ chunks: 4 }, { shape: "sphere" }, { hysteresis: 2 }] as const) {
      assert.equal(distance.equals(new ViewDistance({ chunks: 3, ...change })), false);
    }
  });

  it("rejects a negative radius or hysteresis", () => {
    for (const options of [{ chunks: -1 }, { chunks: 1, hysteresis: -1 }]) {
      assert.throws(() => new ViewDistance(options), RangeError);
    }
  });

  it("admits within the radius and retains one hysteresis further", () => {
    const distance = new ViewDistance({ chunks: 1 });
    for (const [x, admitted, retained] of [
      [15, true, true],
      [24, false, true],
      [33, false, false]
    ] as const) {
      assert.equal(distance.admits(x, 1000, 0, 16), admitted, `admits ${x}`);
      assert.equal(distance.retains(x, 1000, 0, 16), retained, `retains ${x}`);
    }
    const sphere = new ViewDistance({ chunks: 1, shape: "sphere" });
    assert.equal(sphere.admits(0, 1000, 0, 16), false);
    assert.equal(sphere.admits(0, 15, 0, 16), true);
  });
});
