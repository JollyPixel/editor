// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { LayerMask } from "../src/index.ts";

describe("LayerMask", () => {
  test("holds the layers it is built from", () => {
    const mask = LayerMask.from([0, 3, 31]);

    assert.deepEqual([...mask.layers()], [0, 3, 31]);
    assert.strictEqual(mask.bits, 0x80000009);
    assert.strictEqual(mask.has(3), true);
    assert.strictEqual(mask.has(4), false);
  });

  test("returns a new mask with a layer added or removed", () => {
    const mask = LayerMask.DEFAULT;

    const added = mask.with(31);
    const removed = added.without(0);

    assert.deepEqual([...mask.layers()], [0]);
    assert.deepEqual([...added.layers()], [0, 31]);
    assert.deepEqual([...removed.layers()], [31]);
    assert.strictEqual(removed.bits, 0x80000000);
  });

  test("compares and overlaps other masks", () => {
    const mask = new LayerMask(0b0110);

    assert.strictEqual(mask.equals(LayerMask.from([1, 2])), true);
    assert.strictEqual(mask.overlaps(new LayerMask(0b0100)), true);
    assert.strictEqual(mask.overlaps(LayerMask.DEFAULT), false);
    assert.strictEqual(LayerMask.DEFAULT.isDefault, true);
    assert.strictEqual(LayerMask.ALL.isDefault, false);
    assert.strictEqual(LayerMask.NONE.overlaps(LayerMask.ALL), false);
  });

  test("serializes to its bits", () => {
    assert.strictEqual(JSON.stringify({ layers: LayerMask.from([2]) }), "{\"layers\":4}");
  });

  test("rejects a layer or bits out of range", () => {
    assert.throws(() => LayerMask.from([32]), RangeError);
    assert.throws(() => LayerMask.DEFAULT.with(-1), RangeError);
    assert.throws(() => LayerMask.DEFAULT.has(1.5), RangeError);
    assert.throws(() => new LayerMask(-1), RangeError);
    assert.throws(() => new LayerMask(2 ** 32), RangeError);
  });
});
