// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Easing,
  type EasingJSON
} from "#src/index.ts";
import { everyEasing } from "./helpers/easings.ts";

describe("Easing values", () => {
  test("should normalize parameters into their bounds", () => {
    assert.deepEqual(Easing.from({
      type: "cubicBezier",
      x1: -1,
      y1: 3,
      x2: 5,
      y2: Number.NaN
    }).toJSON(), {
      type: "cubicBezier",
      x1: 0,
      y1: 3,
      x2: 1,
      y2: 1
    });
    assert.deepEqual(Easing.from({
      type: "steps",
      count: 2.6,
      fromStart: false
    }).toJSON(), {
      type: "steps",
      count: 3,
      fromStart: false
    });
    assert.deepEqual(Easing.from({
      type: "elastic",
      direction: "in",
      amplitude: 0.2,
      period: 9
    }).toJSON(), {
      type: "elastic",
      direction: "in",
      amplitude: 1,
      period: 2
    });
  });

  test("should drop unknown keys", () => {
    const json = {
      type: "sine",
      direction: "in",
      power: 4
    } as EasingJSON;

    assert.deepEqual(Easing.from(json).toJSON(), {
      type: "sine",
      direction: "in"
    });
  });

  test("should parse what it serializes", () => {
    for (const easing of everyEasing()) {
      const parsed = Easing.parse(JSON.parse(JSON.stringify(easing)));

      assert.ok(parsed !== null);
      assert.equal(parsed.equals(easing), true);
    }
  });

  test("should reject a value without a known type", () => {
    for (const value of [
      null,
      "outQuad",
      [],
      { direction: "in" },
      { type: "wobble" }
    ]) {
      assert.equal(Easing.parse(value), null, JSON.stringify(value));
    }
  });

  test("should fill missing or invalid fields from the type defaults", () => {
    const cases: [unknown, EasingJSON][] = [
      [{ type: "quad" }, { type: "quad", direction: "out" }],
      [{ type: "quad", direction: "sideways" }, { type: "quad", direction: "out" }],
      [{ type: "power", direction: "in", power: "2" }, { type: "power", direction: "in", power: 2 }],
      [
        { type: "back", overshoot: Number.POSITIVE_INFINITY },
        { type: "back", direction: "out", overshoot: 1.70158 }
      ],
      [
        { type: "cubicBezier", x1: 0.1, y1: 0.2, x2: 0.3 },
        { type: "cubicBezier", x1: 0.1, y1: 0.2, x2: 0.3, y2: 1 }
      ],
      [{ type: "steps", count: 4 }, { type: "steps", count: 4, fromStart: false }]
    ];

    for (const [value, expected] of cases) {
      assert.deepEqual(Easing.parse(value)?.toJSON(), expected, JSON.stringify(value));
    }
  });

  test("should replace a non-finite parameter with the type default", () => {
    assert.deepEqual(Easing.from({
      type: "steps",
      count: Number.NaN,
      fromStart: true
    }).toJSON(), {
      type: "steps",
      count: 5,
      fromStart: true
    });
  });

  test("should expose the direction of directional types only", () => {
    assert.equal(Easing.create("expo").direction, "out");
    assert.equal(Easing.create("steps").direction, null);
  });

  test("should keep the direction when changing type", () => {
    const quad = Easing.from({
      type: "quad",
      direction: "inOut"
    });

    assert.deepEqual(quad.withType("back").toJSON(), {
      type: "back",
      direction: "inOut",
      overshoot: 1.70158
    });
    assert.deepEqual(Easing.create("cubicBezier").withType("sine").toJSON(), {
      type: "sine",
      direction: "out"
    });
  });

  test("should change direction only on types that have one", () => {
    assert.deepEqual(Easing.create("expo").withDirection("outIn").toJSON(), {
      type: "expo",
      direction: "outIn"
    });
    assert.ok(Easing.create("cubicBezier").withDirection("in").equals(Easing.create("cubicBezier")));
  });

  test("should set a parameter through normalization", () => {
    const elastic = Easing.create("elastic");

    assert.deepEqual(elastic.withParameter("period", 5).toJSON(), {
      type: "elastic",
      direction: "out",
      amplitude: 1,
      period: 2
    });
    assert.deepEqual(Easing.create("steps").withParameter("fromStart", true).toJSON(), {
      type: "steps",
      count: 5,
      fromStart: true
    });
    assert.ok(elastic.withParameter("count", 3).equals(elastic));
  });

  test("should compare by value", () => {
    assert.equal(Easing.create("bounce").equals(Easing.create("bounce")), true);
    assert.equal(Easing.create("bounce").equals(Easing.create("circ")), false);
    assert.equal(Easing.create("cubicBezier").equals(Easing.from({
      type: "cubicBezier",
      x1: 0.42,
      y1: 0,
      x2: 0.58,
      y2: 0.9
    })), false);
  });

  test("should return a copy from toJSON", () => {
    const easing = Easing.create("power");
    const json = easing.toJSON();
    Reflect.set(json, "power", 8);

    assert.deepEqual(easing.toJSON(), {
      type: "power",
      direction: "out",
      power: 2
    });
  });
});
