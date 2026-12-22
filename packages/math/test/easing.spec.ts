// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  Easing,
  EASING_TYPES,
  type EasingJSON
} from "#src/index.ts";
import {
  EASING,
  PROGRESS
} from "./helpers/arbitraries.ts";
import { assertClose } from "./helpers/assertClose.ts";

describe("Easing", () => {
  test("should run from 0 to 1, clamp time and stay finite for any parameters", () => {
    fc.assert(
      fc.property(EASING, PROGRESS, (easing, t) => {
        assertClose([-1, 0, 1, 2].map((time) => easing.evaluate(time)), [0, 0, 1, 1]);
        assert.ok(Number.isFinite(easing.evaluate(t)));
      })
    );
  });

  test("should follow the curve of each type and direction", () => {
    const cases: [EasingJSON, t: number, expected: number][] = [
      [{ type: "sine", direction: "in" }, 0.5, 1 - Math.SQRT1_2],
      [{ type: "quad", direction: "in" }, 0.5, 0.25],
      [{ type: "quad", direction: "out" }, 0.5, 0.75],
      [{ type: "quad", direction: "inOut" }, 0.25, 0.125],
      [{ type: "quad", direction: "inOut" }, 0.75, 0.875],
      [{ type: "quad", direction: "outIn" }, 0.25, 0.375],
      [{ type: "quad", direction: "outIn" }, 0.75, 0.625],
      [{ type: "expo", direction: "in" }, 0.5, 0.03125],
      [{ type: "circ", direction: "in" }, 0.6, 0.2],
      [{ type: "bounce", direction: "out" }, 0.5, 0.765625],
      [{ type: "power", direction: "in", power: 3 }, 0.5, 0.125],
      [{ type: "back", direction: "in", overshoot: 2 }, 0.5, -0.125],
      [{ type: "elastic", direction: "out", amplitude: 1, period: 0.3 }, 0.1, 1.25],
      [{ type: "cubicBezier", x1: 0.3, y1: 0.3, x2: 0.6, y2: 0.6 }, 0.37, 0.37],
      [{ type: "steps", count: 4, fromStart: false }, 0.24, 0],
      [{ type: "steps", count: 4, fromStart: false }, 0.3, 0.25],
      [{ type: "steps", count: 4, fromStart: true }, 0.01, 0.25]
    ];
    for (const [json, t, expected] of cases) {
      assertClose([Easing.from(json).evaluate(t)], [expected]);
    }
  });

  test("should solve a cubic bezier like the CSS ease keyword", () => {
    const ease = Easing.from({ type: "cubicBezier", x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 });

    assertClose([ease.evaluate(0.25), ease.evaluate(0.5)], [0.4085, 0.8024], 1e-4);
  });

  test("should never go back when the bezier handles stay in the unit square", () => {
    fc.assert(
      fc.property(
        fc.tuple(PROGRESS, PROGRESS, PROGRESS, PROGRESS),
        PROGRESS,
        PROGRESS,
        ([x1, y1, x2, y2], a, b) => {
          const ease = Easing.from({ type: "cubicBezier", x1, y1, x2, y2 });

          assert.ok(ease.evaluate(Math.min(a, b)) <= ease.evaluate(Math.max(a, b)) + 1e-6);
        }
      )
    );
  });

  test("should parse what it serializes", () => {
    fc.assert(
      fc.property(EASING, (easing) => {
        assert.ok(Easing.parse(JSON.parse(JSON.stringify(easing)))?.equals(easing));
      })
    );
  });

  test("should treat -0 and 0 as the same parameter", () => {
    const negative = Easing.create("cubicBezier").withParameter("y1", -0);

    assert.ok(negative.equals(Easing.create("cubicBezier").withParameter("y1", 0)));
  });

  test("should normalize any fields of a known type once and for all", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...EASING_TYPES),
        fc.dictionary(
          fc.constantFrom("direction", "power", "overshoot", "period", "x1", "y1", "count", "fromStart"),
          fc.anything()
        ),
        (type, fields) => {
          const easing = Easing.parse({ ...fields, type });

          assert.ok(easing);
          assert.ok(Easing.from(easing.toJSON()).equals(easing));
        }
      )
    );
  });

  test("should reject a value without a known type", () => {
    for (const value of [null, "outQuad", [], { direction: "in" }, { type: "wobble" }]) {
      assert.equal(Easing.parse(value), null, JSON.stringify(value));
    }
  });

  test("should default invalid fields, clamp the others and drop unknown keys", () => {
    const cases: [unknown, EasingJSON][] = [
      [{ type: "quad", power: 4 }, { type: "quad", direction: "out" }],
      [{ type: "quad", direction: "sideways" }, { type: "quad", direction: "out" }],
      [{ type: "power", direction: "in", power: "2" }, { type: "power", direction: "in", power: 2 }],
      [{ type: "power", power: 99 }, { type: "power", direction: "out", power: 10 }],
      [{ type: "back", overshoot: Infinity }, { type: "back", direction: "out", overshoot: 1.70158 }],
      [
        { type: "elastic", amplitude: 0.2, period: 9 },
        { type: "elastic", direction: "out", amplitude: 1, period: 2 }
      ],
      [{ type: "cubicBezier", x1: -1, y1: 3, x2: 5 }, { type: "cubicBezier", x1: 0, y1: 3, x2: 1, y2: 1 }],
      [
        { type: "cubicBezier", y1: -1e308, y2: 1e308 },
        { type: "cubicBezier", x1: 0.42, y1: -10, x2: 0.58, y2: 10 }
      ],
      [{ type: "steps", count: 2.6 }, { type: "steps", count: 3, fromStart: false }]
    ];
    for (const [value, expected] of cases) {
      assert.deepEqual(Easing.parse(value)?.toJSON(), expected, JSON.stringify(value));
    }
  });

  test("should change one field and ignore those the type lacks", () => {
    const steps = Easing.create("steps");
    const back = Easing.create("quad").withDirection("inOut").withType("back");

    assert.deepEqual(back.toJSON(), { type: "back", direction: "inOut", overshoot: 1.70158 });
    assert.equal(back.direction, "inOut");
    assert.equal(back.withParameter("overshoot", 99).equals(back), false);
    assert.equal(steps.withParameter("fromStart", true).equals(steps), false);
    assert.equal(steps.direction, null);
    assert.ok(steps.withDirection("in").withParameter("power", 3).equals(steps));
    assert.equal(steps.withType("sine").direction, "out");
  });
});
