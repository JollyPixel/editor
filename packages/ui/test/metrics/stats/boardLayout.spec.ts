// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  chartScale,
  layoutBoardGroup,
  sparklinePoints,
  type ChartSeries
} from "../../../src/metrics/stats/boardLayout.ts";

function series(
  history: readonly number[],
  budget?: number
): ChartSeries {
  return {
    metric: {
      id: "ms",
      label: "Frame",
      budget
    },
    history
  };
}

describe("layoutBoardGroup", () => {
  it("splits a group into chart series, figures and rows", () => {
    const layout = layoutBoardGroup({
      title: "Frame",
      metrics: [
        { id: "fps", label: "FPS", view: "figure" },
        { id: "ms", label: "Frame", unit: "ms", view: "chart" },
        { id: "calls", label: "Draw calls" },
        { id: "worstMs", label: "Worst", unit: "ms", view: "chart" },
        { id: "programs", label: "Shader programs", view: "value" }
      ]
    });

    assert.equal(layout.title, "Frame");
    assert.deepEqual(layout.chart?.series.map((metric) => metric.id), ["ms", "worstMs"]);
    assert.equal(layout.chart?.format(4), "4.0 ms");
    assert.deepEqual(layout.figures.map((metric) => metric.id), ["fps", "ms", "worstMs"]);
    assert.deepEqual(
      layout.rows.map(({ metric, sparkline }) => [metric.id, sparkline]),
      [["calls", true], ["programs", false]]
    );
  });

  it("has no chart without charted metrics", () => {
    const layout = layoutBoardGroup({
      title: null,
      metrics: [{ id: "calls", label: "Draw calls" }]
    });

    assert.equal(layout.chart, null);
  });

  it("refuses charted metrics formatted differently", () => {
    assert.throws(() => layoutBoardGroup({
      title: "Frame",
      metrics: [
        { id: "ms", label: "Frame", unit: "ms", view: "chart" },
        { id: "calls", label: "Draw calls", unit: "count", view: "chart" }
      ]
    }), {
      name: "TypeError",
      message: /"calls" of group "Frame" does not format its values like "ms"/
    });
  });
});

describe("chartScale", () => {
  it("leaves headroom above the highest value and places a budget within it", () => {
    assert.deepEqual(
      chartScale([series([4, 8], 10), series([12])]),
      { max: 15, guide: { value: 10, offset: 1 / 3 } }
    );
  });

  it("drops a budget above the scale and keeps an empty chart drawable", () => {
    assert.deepEqual(chartScale([series([2], 16)]), { max: 2.5, guide: null });
    assert.deepEqual(chartScale([series([])]), { max: 1, guide: null });
  });
});

describe("sparklinePoints", () => {
  it("spreads the history across 100 units, higher values upward", () => {
    assert.equal(sparklinePoints([0, 5, 10], 0, 10, 20), "0,20 50,10 100,0");
  });

  it("clamps values outside the range and draws a flat history at the bottom", () => {
    assert.equal(sparklinePoints([-5, 15], 0, 10, 20), "0,20 100,0");
    assert.equal(sparklinePoints([3, 3], 3, 3, 20), "0,20 100,20");
  });
});
