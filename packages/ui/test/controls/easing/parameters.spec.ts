// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  CubicBezierEasingJSON,
  EasingJSON
} from "@jolly-pixel/math";

// Import Internal Dependencies
import { BezierControl } from "../../../src/controls/easing/BezierControl.ts";
import {
  describeEasing,
  easingParameters,
  EASING_TYPE_OPTIONS,
  type NumberParameter
} from "../../../src/controls/easing/parameters.ts";

// CONSTANTS
const kBezier: CubicBezierEasingJSON = {
  type: "cubicBezier",
  x1: 0.42,
  y1: 0,
  x2: 0.58,
  y2: 1
};

function numberParameter(
  json: EasingJSON,
  key: string
): NumberParameter {
  const parameter = easingParameters(json).find((candidate) => candidate.key === key);
  assert.ok(parameter?.kind === "number");

  return parameter;
}

describe("easing parameters", () => {
  test("should list every easing type once", () => {
    const types = EASING_TYPE_OPTIONS.map((option) => option.value);

    assert.equal(new Set(types).size, types.length);
    assert.ok(types.includes("cubicBezier"));
  });

  test("should expose no parameters for fixed curves", () => {
    assert.deepEqual(easingParameters({ type: "linear" }), []);
    assert.deepEqual(easingParameters({
      type: "bounce",
      direction: "in"
    }), []);
  });

  test("should bound each parameter by EASING_BOUNDS", () => {
    const period = numberParameter({
      type: "elastic",
      direction: "out",
      amplitude: 1,
      period: 0.3
    }, "period");

    assert.deepEqual([period.min, period.max, period.value], [0.05, 2, 0.3]);
  });

  test("should bound bezier x to [0, 1] and let y overshoot", () => {
    const x1 = numberParameter(kBezier, "x1");
    const y1 = numberParameter(kBezier, "y1");

    assert.deepEqual([x1.min, x1.max], [0, 1]);
    assert.deepEqual([y1.min, y1.max], [-1, 2]);
  });

  test("should step the steps count by whole numbers", () => {
    const json: EasingJSON = {
      type: "steps",
      count: 5,
      fromStart: false
    };
    const fromStart = easingParameters(json).find((candidate) => candidate.key === "fromStart");

    assert.equal(numberParameter(json, "count").step, 1);
    assert.ok(fromStart?.kind === "boolean");
    assert.equal(fromStart.value, false);
  });

  test("should read a bezier handle as a curve point", () => {
    assert.deepEqual(new BezierControl(kBezier, 1).point, {
      t: 0.42,
      value: 0
    });
    assert.deepEqual(new BezierControl(kBezier, 2).point, {
      t: 0.58,
      value: 1
    });
  });

  test("should move a bezier handle on a 0.01 grid within bounds", () => {
    assert.deepEqual(new BezierControl(kBezier, 1).moveTo({ t: 0.123456, value: -3 }).json, {
      ...kBezier,
      x1: 0.12,
      y1: -1
    });
    assert.deepEqual(new BezierControl(kBezier, 2).moveTo({ t: 1.4, value: 1.234 }).json, {
      ...kBezier,
      x2: 1,
      y2: 1.23
    });
  });

  test("should describe an easing for assistive technology", () => {
    assert.equal(describeEasing({ type: "linear" }), "Linear");
    assert.equal(describeEasing({
      type: "quad",
      direction: "inOut"
    }), "In-out quad");
    assert.equal(describeEasing({
      type: "power",
      direction: "out",
      power: 3
    }), "Out power 3");
    assert.equal(describeEasing(kBezier), "Cubic bezier 0.42, 0, 0.58, 1");
    assert.equal(describeEasing({
      type: "steps",
      count: 4,
      fromStart: true
    }), "Steps 4 from start");
  });
});
