// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { LayerMask } from "../src/index.ts";

describe("LayerMask", () => {
  test("holds the layers it is built from, and gains or loses one as a new mask", () => {
    const mask = LayerMask.from([0, 3, 31]);
    assert.deepEqual([...mask.layers()], [0, 3, 31]);
    assert.equal(mask.bits, 0x80000009);
    assert.equal(mask.has(3), true);
    assert.equal(mask.has(4), false);
    const added = LayerMask.DEFAULT.with(31);
    assert.deepEqual([...added.layers()], [0, 31]);
    assert.equal(added.without(0).bits, 0x80000000);
    assert.deepEqual([...LayerMask.DEFAULT.layers()], [0]);
  });

  test("compares and overlaps other masks", () => {
    const mask = new LayerMask(0b0110);
    assert.equal(mask.equals(LayerMask.from([1, 2])), true);
    assert.equal(mask.overlaps(new LayerMask(0b0100)), true);
    assert.equal(mask.overlaps(LayerMask.DEFAULT), false);
    assert.equal(LayerMask.DEFAULT.isDefault, true);
    assert.equal(LayerMask.ALL.isDefault, false);
    assert.equal(LayerMask.NONE.overlaps(LayerMask.ALL), false);
  });

  test("serializes to its bits, and parses nothing else", () => {
    assert.equal(JSON.stringify({ layers: LayerMask.from([2]) }), "{\"layers\":4}");
    assert.equal(LayerMask.parse(4)?.bits, 4);
    for (const value of [-1, 1.5, 2 ** 32, "4", null]) {
      assert.equal(LayerMask.parse(value), undefined);
    }
  });

  test("rejects a layer or bits out of range", () => {
    for (const layer of [32, -1, 1.5]) {
      assert.throws(() => LayerMask.from([layer]), RangeError);
    }
    for (const bits of [-1, 2 ** 32]) {
      assert.throws(() => new LayerMask(bits), RangeError);
    }
  });
});
