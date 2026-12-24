// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ClipSampler } from "#src/model/sampling/ClipSampler.ts";
import { KeyCurve } from "#src/model/sampling/KeyCurve.ts";
import {
  clip,
  key
} from "../helpers/clips.ts";

describe("KeyCurve", () => {
  test("samples with the earlier key's mode, holding the ends", () => {
    const ends = [key(100, 1), key(200, 3)];
    const mixed = [key(0, 0), key(100, 10, "step"), key(200, 20), key(300, 40)];
    const smooth = [key(0, 0, "smooth"), key(100, 10)];
    const cases: [name: string, keys: typeof ends, tick: number, x: number | undefined][] = [
      ["no key", [], 0, undefined],
      ["before the first key", ends, 0, 1],
      ["after the last key", ends, 300, 3],
      ["linear", mixed, 25, 2.5],
      ["on the key ending a step", mixed, 200, 20],
      ["step", mixed, 199, 10],
      ["a later segment", mixed, 250, 30],
      ["smooth, halfway", smooth, 50, 5],
      ["smooth, easing in", smooth, 25, 1.5625],
      ["past a full turn", [key(0, 0), key(100, -720)], 50, -360]
    ];

    for (const [name, keys, tick, x] of cases) {
      assert.equal(new KeyCurve(keys).sample(tick)?.x, x, name);
    }
  });

  test("rejects keys out of tick order and shares no value with its callers", () => {
    assert.throws(() => new KeyCurve([key(100, 0), key(100, 1)]), RangeError);

    const value = { x: 10, y: 0, z: 0 };
    const curve = new KeyCurve([key(0, 0), { ...key(100, 0), value }]);
    for (const shared of [value, curve.at(100)?.value, curve.toJSON()[1].value]) {
      Object.assign(shared ?? {}, { x: 99 });
    }
    assert.equal(curve.sample(100)?.x, 10);
  });
});

test("ClipSampler samples each track's keyed channels only, found by path in any case", () => {
  const samples = new ClipSampler(clip("walk", {
    tracks: [
      { path: "body", position: [key(0, 0), { ...key(100, 4), value: { x: 4, y: 6, z: 8 } }] },
      { path: "body/arm", rotation: [key(0, 90)], scale: [key(0, 2)] }
    ]
  })).sample(50);

  assert.deepEqual([...samples], [
    { path: "body", position: { x: 2, y: 3, z: 4 } },
    { path: "body/arm", rotation: { x: 90, y: 0, z: 0 }, scale: { x: 2, y: 0, z: 0 } }
  ]);
  assert.equal(samples.get("Body/ ARM ")?.rotation?.x, 90);
});
