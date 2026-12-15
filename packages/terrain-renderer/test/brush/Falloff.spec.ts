// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Falloff,
  FALLOFF_CURVES
} from "#src/index.ts";

describe("Falloff", () => {
  test("every curve is full at the centre, never rises outward and is zero past the radius", () => {
    for (const curve of FALLOFF_CURVES) {
      assert.equal(new Falloff(curve).weight(0), 1, curve);
      assert.equal(new Falloff(curve).weight(1.01), 0, curve);
      for (let distance = 0.05; distance <= 1; distance += 0.05) {
        assert.ok(new Falloff(curve).weight(distance) <= new Falloff(curve).weight(distance - 0.05), curve);
      }
    }
    assert.equal(new Falloff("constant").weight(1), 1);
    assert.equal(new Falloff("linear").weight(1), 0);
  });

  test("the inner ring sits where the weight drops to a half", () => {
    for (const curve of FALLOFF_CURVES) {
      const distance = new Falloff(curve).halfDistance;
      if (curve === "constant") {
        assert.equal(distance, null);
      }
      else {
        assert.ok(distance !== null);
        assert.ok(Math.abs(new Falloff(curve).weight(distance) - 0.5) < 1e-5, curve);
      }
    }
    const linearHalfWeightDistance = new Falloff("linear").halfDistance;
    assert.ok(linearHalfWeightDistance !== null);
    assert.ok(Math.abs(linearHalfWeightDistance - 0.5) < 1e-6);
  });
});
