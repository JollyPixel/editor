// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  dispatchTag,
  numericOptions,
  toJollyOptions
} from "../../src/facade/dispatch.ts";

// CONSTANTS
const kVector3 = { x: 0, y: 0, z: 0 };
const kVector4 = { x: 0, y: 0, z: 0, w: 1 };
const kFlags = { Default: 1, Player: 2, Terrain: 4 };
const kBounds = { min: 0, max: 10 };

describe("facade.dispatchTag", () => {
  const cases: [tag: string, ...args: Parameters<typeof dispatchTag>][] = [
    ["jolly-checkbox", true],
    ["jolly-toggle", true, { view: "toggle" }],
    ["jolly-number", 5],
    ["jolly-number", 5, { step: 1 }],
    ["jolly-slider", 5, kBounds],
    ["jolly-spin-slider", 5, { ...kBounds, view: "spin" }],
    ["jolly-number", 5, { min: 0, view: "spin" }],
    ["jolly-layer-grid", 5, { view: "layers" }],
    ["jolly-layer-grid", 5, { ...kBounds, view: "layers" }],
    ["jolly-text", "BoxName"],
    ["jolly-text", "5", { view: "layers" }],
    ["jolly-color", "#4488ff"],
    ["jolly-color", "#4488FF"],
    ["jolly-color", "#4488ffcc"],
    ["jolly-select", "xz", { options: { xz: "xz", xy: "xy" } }],
    ["jolly-select", 1, { ...kBounds, options: kFlags }],
    ["jolly-select", kVector3, { options: { origin: kVector3 } }],
    ["jolly-select", "player", { options: { Player: "player" }, view: "flags" }],
    ["jolly-button-group", "xz", { options: { xz: "xz" }, view: "buttons" }],
    ["jolly-flags", 5, { options: kFlags, view: "flags" }],
    ["jolly-range", { from: 0, to: 1 }],
    ["jolly-range", { from: 0, to: 1, x: 0, y: 0 }],
    ["jolly-vector2", { x: 0, y: 0 }],
    ["jolly-vector2", { x: 0, z: 0 }],
    ["jolly-vector2", { y: 0, z: 0 }],
    ["jolly-point2d", { x: 0, y: 0 }, { view: "point2d" }],
    ["jolly-vector3", kVector3],
    ["jolly-vector3", kVector3, { view: "quaternion" }],
    ["jolly-vector4", kVector4],
    ["jolly-quaternion", kVector4, { view: "quaternion" }],
    ["jolly-easing", { type: "quad", direction: "out" }]
  ];
  for (const [tag, value, options] of cases) {
    test(`${JSON.stringify(value)} with ${JSON.stringify(options ?? {})} is a ${tag}`, () => {
      assert.equal(dispatchTag(value, options), tag);
    });
  }

  test("throws for a value with no matching control", () => {
    assert.throws(() => dispatchTag(undefined), TypeError);
    assert.throws(() => dispatchTag({ type: "wobble" }), TypeError);
  });
});

test("facade.toJollyOptions maps a record to options in declaration order", () => {
  assert.deepEqual(toJollyOptions({ xz: "a", xy: "b" }), [
    { value: "a", label: "xz" },
    { value: "b", label: "xy" }
  ]);
});

test("facade.numericOptions drops entries that are not numbers", () => {
  assert.deepEqual(numericOptions({ Default: 1, Broken: "2", Terrain: 4 }), [
    { value: 1, label: "Default" },
    { value: 4, label: "Terrain" }
  ]);
});
