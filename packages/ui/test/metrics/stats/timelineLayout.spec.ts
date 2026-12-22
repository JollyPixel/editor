// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import { Capture } from "@jolly-pixel/profiler";

// Import Internal Dependencies
import {
  frameLanes,
  slowestFrame
} from "../../../src/metrics/stats/timelineLayout.ts";

function capture(): Capture {
  return new Capture({
    startedAt: 0,
    metrics: [],
    samples: [],
    frames: [
      { start: 20, duration: 30 },
      { start: 0, duration: 10 }
    ],
    spans: [
      { name: "Scene", track: "Passes", start: 22, duration: 15 },
      { name: "Shadow", track: "Passes", start: 25, duration: 6 },
      { name: "Output", track: "Passes", start: 37, duration: 2 },
      { name: "Long frame", track: "Long frames", start: 10, duration: 100 },
      { name: "early", track: "Passes", start: 1, duration: 2 }
    ]
  });
}

describe("timelineLayout", () => {
  it("picks the slowest frame", () => {
    assert.equal(slowestFrame(capture().frames), 1);
    assert.equal(slowestFrame([]), -1);
  });

  it("lays out the spans overlapping a frame by track, nested by time, clipped to it", () => {
    const lanes = frameLanes(capture(), { start: 20, duration: 30 });

    assert.deepEqual(lanes.map((lane) => {
      return {
        track: lane.track,
        rows: lane.rows,
        boxes: lane.boxes.map((box) => [box.span.name, box.depth, box.left, box.width])
      };
    }), [
      {
        track: "Passes",
        rows: 2,
        boxes: [["Scene", 0, 2 / 30, 0.5], ["Shadow", 1, 5 / 30, 0.2], ["Output", 0, 17 / 30, 2 / 30]]
      },
      { track: "Long frames", rows: 1, boxes: [["Long frame", 0, 0, 1]] }
    ]);
  });

  it("nests a span starting with its enclosing one under it", () => {
    const lanes = frameLanes(new Capture({
      startedAt: 0,
      metrics: [],
      samples: [],
      frames: [],
      spans: [
        { name: "inner", start: 0, duration: 4 },
        { name: "outer", start: 0, duration: 10 }
      ]
    }), { start: 0, duration: 10 });

    assert.deepEqual(lanes[0].boxes.map((box) => [box.span.name, box.depth]), [["inner", 1], ["outer", 0]]);
  });
});
