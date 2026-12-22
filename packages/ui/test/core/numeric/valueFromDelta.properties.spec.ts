// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  deltaFromValue,
  valueFromDelta
} from "../../../src/core/numeric/valueFromDelta.ts";

// CONSTANTS
const kStep = fc.constantFrom(1, 2, 5, 0.1, 0.25, 0.5, 0.01);
const kStart = fc.integer({ min: -10000, max: 10000 });
const kPixelsPerStep = fc.constantFrom(1, 2, 4, 8);
const kDelta = fc.integer({ min: -5000, max: 5000 });
const kMultiplier = fc.constantFrom(0.1, 1, 10);
const kScrub = fc.record({
  start: kStart,
  step: kStep,
  pixelsPerStep: kPixelsPerStep,
  multiplier: kMultiplier
});

describe("valueFromDelta properties", () => {
  test("dragging back to the pixels of an on-grid value lands on it", () => {
    fc.assert(
      fc.property(kStart, kStep, kPixelsPerStep, fc.integer({ min: -500, max: 500 }), (
        startSteps,
        step,
        pixelsPerStep,
        steps
      ) => {
        const start = Number((startSteps * step).toFixed(2));
        const value = Number(((startSteps + steps) * step).toFixed(2));
        const deltaPx = deltaFromValue({
          start,
          value,
          step,
          pixelsPerStep
        });

        assert.strictEqual(valueFromDelta({
          start,
          deltaPx,
          step,
          pixelsPerStep
        }), value);
      })
    );
  });

  test("a longer drag never gives a smaller value", () => {
    fc.assert(
      fc.property(kScrub, kDelta, kDelta, (
        { start, step, pixelsPerStep, multiplier },
        a,
        b
      ) => {
        const shorter = valueFromDelta({
          start,
          deltaPx: Math.min(a, b),
          step,
          pixelsPerStep,
          multiplier
        });
        const longer = valueFromDelta({
          start,
          deltaPx: Math.max(a, b),
          step,
          pixelsPerStep,
          multiplier
        });

        assert.ok(shorter <= longer);
      })
    );
  });

  test("the value stays inside the bounds", () => {
    fc.assert(
      fc.property(kStart, kStep, kDelta, kStart, fc.nat({ max: 20000 }), (
        start,
        step,
        deltaPx,
        min,
        span
      ) => {
        const value = valueFromDelta({
          start,
          deltaPx,
          step,
          min,
          max: min + span
        });

        assert.ok(value >= min && value <= min + span);
      })
    );
  });

  test("a drag shorter than half a step keeps the start value", () => {
    fc.assert(
      fc.property(kStart, kStep, kPixelsPerStep, fc.double({ min: -0.49, max: 0.49, noNaN: true }), (
        start,
        step,
        pixelsPerStep,
        fraction
      ) => {
        assert.ok(valueFromDelta({
          start,
          deltaPx: fraction * pixelsPerStep,
          step,
          pixelsPerStep
        }) === start);
      })
    );
  });
});
