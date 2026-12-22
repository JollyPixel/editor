// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";
import {
  EASING_DIRECTIONS,
  EASING_TYPES,
  Easing
} from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  EasingGraph,
  type EasingGraphFrame
} from "../../../src/controls/easing/EasingGraph.ts";

// CONSTANTS
const kTolerance = 0.01;

const kEasing: fc.Arbitrary<Easing> = fc
  .record({
    type: fc.constantFrom(...EASING_TYPES),
    direction: fc.constantFrom(...EASING_DIRECTIONS),
    power: fc.double({ min: 0.1, max: 10, noNaN: true }),
    overshoot: fc.double({ min: 0, max: 10, noNaN: true }),
    amplitude: fc.double({ min: 1, max: 10, noNaN: true }),
    period: fc.double({ min: 0.05, max: 2, noNaN: true }),
    x1: fc.double({ min: 0, max: 1, noNaN: true }),
    y1: fc.double({ min: -1, max: 2, noNaN: true }),
    x2: fc.double({ min: 0, max: 1, noNaN: true }),
    y2: fc.double({ min: -1, max: 2, noNaN: true }),
    count: fc.integer({ min: 1, max: 100 }),
    fromStart: fc.boolean()
  })
  .map((json) => Easing.parse(json))
  .filter((easing) => easing !== null);

const kFrame: fc.Arbitrary<EasingGraphFrame> = fc
  .record({
    width: fc.integer({ min: 40, max: 800 }),
    height: fc.integer({ min: 40, max: 800 }),
    inset: fc.integer({ min: 0, max: 16 })
  });

const kInclude = fc.array(fc.double({ min: -3, max: 4, noNaN: true }), { maxLength: 4 });

function* pathPoints(
  path: string
): IterableIterator<[number, number]> {
  for (const match of path.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)) {
    yield [Number(match[1]), Number(match[2])];
  }
}

describe("EasingGraph properties", () => {
  test("a fitted graph draws the whole curve inside its frame's inset", () => {
    fc.assert(
      fc.property(kEasing, kFrame, (easing, frame) => {
        const graph = EasingGraph.fit(easing, frame);
        const { width, height, inset } = frame;

        for (const [x, y] of pathPoints(graph.path(easing))) {
          assert.ok(x >= inset - kTolerance && x <= width - inset + kTolerance, `x ${x}`);
          assert.ok(y >= inset - kTolerance && y <= height - inset + kTolerance, `y ${y}`);
        }
      })
    );
  });

  test("a fitted range covers 0 to 1 and every included value", () => {
    fc.assert(
      fc.property(kEasing, kFrame, kInclude, (easing, frame, include) => {
        const { range } = EasingGraph.fit(easing, frame, { include });

        for (const value of [0, 1, ...include]) {
          assert.ok(value >= range.min && value <= range.max, `${value} outside ${range.min}..${range.max}`);
        }
      })
    );
  });

  test("a point mapped to the graph and back is the same point", () => {
    fc.assert(
      fc.property(
        kEasing,
        kFrame,
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (easing, frame, t, ratio) => {
          fc.pre(frame.width > frame.inset * 2 && frame.height > frame.inset * 2);
          const graph = EasingGraph.fit(easing, frame);
          const value = graph.range.min + (ratio * (graph.range.max - graph.range.min));
          const back = graph.toCurve(graph.toPoint(t, value));

          assert.ok(Math.abs(back.t - t) < 1e-9);
          assert.ok(Math.abs(back.value - value) < 1e-9);
        }
      )
    );
  });

  test("grid rows run top to bottom with exactly the 0 and 1 rows as baselines", () => {
    fc.assert(
      fc.property(kEasing, kFrame, (easing, frame) => {
        const rows = [...EasingGraph.fit(easing, frame).rows()];

        assert.strictEqual(rows.filter((row) => row.baseline).length, 2);
        for (let index = 1; index < rows.length; index++) {
          assert.ok(rows[index].position < rows[index - 1].position);
        }
      })
    );
  });
});
