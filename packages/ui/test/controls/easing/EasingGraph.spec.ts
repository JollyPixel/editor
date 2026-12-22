// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Easing } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  EasingGraph,
  type EasingGraphFrame
} from "../../../src/controls/easing/EasingGraph.ts";

// CONSTANTS
const kFrame: EasingGraphFrame = {
  width: 200,
  height: 200,
  inset: 10
};

describe("EasingGraph", () => {
  test("should pad the unit range by a quarter, snapped to tenths", () => {
    const graph = EasingGraph.fit(Easing.linear, kFrame);

    assert.deepEqual(graph.range, {
      min: -0.3,
      max: 1.3
    });
  });

  test("should grow the range for overshooting curves and included values", () => {
    const elastic = EasingGraph.fit(Easing.create("elastic"), kFrame);
    const handles = EasingGraph.fit(Easing.linear, kFrame, {
      include: [-0.8, 1]
    });
    const tight = EasingGraph.fit(Easing.linear, kFrame, {
      padding: 0
    });

    assert.ok(elastic.range.max > 1.3);
    assert.equal(handles.range.min, -1.1);
    assert.deepEqual(tight.range, {
      min: 0,
      max: 1
    });
  });

  test("should map curve corners inside the inset", () => {
    const graph = new EasingGraph(kFrame, {
      min: 0,
      max: 1
    });

    assert.deepEqual(graph.toPoint(0, 0), {
      x: 10,
      y: 190
    });
    assert.deepEqual(graph.toPoint(1, 1), {
      x: 190,
      y: 10
    });
  });

  test("should invert toPoint and clamp to the frame", () => {
    const graph = new EasingGraph(kFrame, {
      min: -0.5,
      max: 1.5
    });
    const point = graph.toPoint(0.25, 0.75);

    assert.deepEqual(graph.toCurve(point), {
      t: 0.25,
      value: 0.75
    });
    assert.deepEqual(graph.toCurve({
      x: -50,
      y: 400
    }), {
      t: 0,
      value: -0.5
    });
  });

  test("should mark the 0 and 1 lines as baselines", () => {
    const graph = new EasingGraph(kFrame, {
      min: -0.2,
      max: 1.2
    });
    const rows = [...graph.rows()];
    const columns = [...graph.columns()];

    assert.equal(rows.length, 15);
    assert.equal(columns.length, 11);
    assert.deepEqual(
      rows.filter((line) => line.baseline).map((line) => line.position),
      [graph.toPoint(0, 0).y, graph.toPoint(0, 1).y]
    );
    assert.equal(columns.filter((line) => line.baseline).length, 2);
  });

  test("should draw steps as a staircase", () => {
    const graph = new EasingGraph(kFrame, {
      min: 0,
      max: 1
    });

    assert.equal(
      graph.path(Easing.from({
        type: "steps",
        count: 2,
        fromStart: false
      })),
      "M10,190 L100,190 L100,100 L190,100 L190,10"
    );
    assert.equal(
      graph.path(Easing.from({
        type: "steps",
        count: 2,
        fromStart: true
      })),
      "M10,190 L10,100 L100,100 L100,10 L190,10"
    );
  });

  test("should sample other curves, bezier included, from start to end", () => {
    const graph = new EasingGraph(kFrame, {
      min: 0,
      max: 1
    });
    const path = graph.path(Easing.from({
      type: "cubicBezier",
      x1: 0.5,
      y1: 0,
      x2: 0.5,
      y2: 1
    }));

    assert.ok(path.startsWith("M10,190 L"));
    assert.ok(path.endsWith(" L190,10"));
  });
});
