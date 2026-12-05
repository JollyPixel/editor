// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Easing,
  EASING_TYPES,
  type EasingJSON
} from "#src/index.ts";
import { everyEasing } from "./helpers/easings.ts";

// CONSTANTS
const kTolerance = 1e-4;

function assertNear(
  actual: number,
  expected: number
): void {
  assert.ok(
    Math.abs(actual - expected) <= kTolerance,
    `expected ${actual} to be near ${expected}`
  );
}

describe("Easing evaluation", () => {
  test("should create every type with its defaults", () => {
    for (const type of EASING_TYPES) {
      assert.equal(Easing.create(type).type, type);
    }
  });

  test("should start at 0 and end at 1 for every type and direction", () => {
    for (const easing of everyEasing()) {
      assertNear(easing.evaluate(0), 0);
      assertNear(easing.evaluate(1), 1);
    }
  });

  test("should clamp time to [0, 1]", () => {
    const easing = Easing.create("quad");

    assert.equal(easing.evaluate(-1), easing.evaluate(0));
    assert.equal(easing.evaluate(2), easing.evaluate(1));
  });

  test("should cross the middle at 0.5 for symmetric directions", () => {
    for (const type of ["sine", "quad", "cubic", "expo", "circ", "back", "elastic"] as const) {
      for (const direction of ["inOut", "outIn"] as const) {
        const easing = Easing.from({
          ...Easing.create(type).toJSON(),
          direction
        } as EasingJSON);

        assertNear(easing.evaluate(0.5), 0.5);
      }
    }
  });

  test("should mirror in and out", () => {
    const easeIn = Easing.from({
      type: "quad",
      direction: "in"
    });
    const easeOut = Easing.from({
      type: "quad",
      direction: "out"
    });

    assertNear(easeIn.evaluate(0.5), 0.25);
    assertNear(easeOut.evaluate(0.5), 0.75);
  });

  test("should match quad with a power of 2", () => {
    const power = Easing.from({
      type: "power",
      direction: "inOut",
      power: 2
    });
    const quad = Easing.from({
      type: "quad",
      direction: "inOut"
    });

    for (const t of [0.1, 0.3, 0.7, 0.9]) {
      assertNear(power.evaluate(t), quad.evaluate(t));
    }
  });

  test("should overshoot with back and elastic", () => {
    const back = Easing.from({
      type: "back",
      direction: "in",
      overshoot: 1.70158
    });
    const elastic = Easing.create("elastic");
    const samples = Array.from({ length: 101 }, (_, index) => elastic.evaluate(index / 100));

    assert.ok(back.evaluate(0.2) < 0);
    assert.ok(Math.max(...samples) > 1);
  });

  test("should solve a cubic bezier like the CSS ease keyword", () => {
    const ease = Easing.from({
      type: "cubicBezier",
      x1: 0.25,
      y1: 0.1,
      x2: 0.25,
      y2: 1
    });

    assertNear(ease.evaluate(0.25), 0.4085);
    assertNear(ease.evaluate(0.5), 0.8024);
  });

  test("should treat a bezier on the diagonal as linear", () => {
    const easing = Easing.from({
      type: "cubicBezier",
      x1: 0.3,
      y1: 0.3,
      x2: 0.6,
      y2: 0.6
    });

    assert.equal(easing.evaluate(0.37), 0.37);
  });

  test("should jump at step boundaries", () => {
    const end = Easing.from({
      type: "steps",
      count: 4,
      fromStart: false
    });
    const start = Easing.from({
      type: "steps",
      count: 4,
      fromStart: true
    });

    assert.equal(end.evaluate(0.24), 0);
    assert.equal(end.evaluate(0.3), 0.25);
    assert.equal(start.evaluate(0.01), 0.25);
  });
});
