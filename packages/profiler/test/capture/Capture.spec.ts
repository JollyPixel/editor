// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { Capture } from "#src/capture/Capture.ts";

function capture(): Capture {
  return new Capture({
    startedAt: Date.UTC(2026, 11, 12, 10),
    metrics: [
      { id: "fps", label: "FPS" },
      { id: "calls", label: "draw calls", unit: "count", group: "Renderer" }
    ],
    samples: [
      { time: 0, values: { fps: 60, calls: 12 } },
      { time: 250.5, values: { fps: 58 } }
    ]
  });
}

describe("Capture", () => {
  it("rejects samples out of time order", () => {
    assert.throws(() => new Capture({
      startedAt: 0,
      metrics: [],
      samples: [
        { time: 10, values: {} },
        { time: 5, values: {} }
      ]
    }), /time order/);
  });

  it("copies its input", () => {
    const values = { fps: 60 };
    const result = new Capture({
      startedAt: 0,
      metrics: [{ id: "fps", label: "FPS" }],
      samples: [{ time: 0, values }]
    });
    values.fps = 1;

    assert.equal(result.samples[0].values.fps, 60);
    assert.ok(Object.isFrozen(result.samples[0].values));
  });

  it("serializes to versioned JSON with an ISO start", () => {
    assert.deepEqual(capture().toJSON(), {
      version: 1,
      startedAt: "2026-12-12T10:00:00.000Z",
      metrics: [
        { id: "fps", label: "FPS" },
        { id: "calls", label: "draw calls", unit: "count", group: "Renderer" }
      ],
      samples: [
        { time: 0, values: { fps: 60, calls: 12 } },
        { time: 250.5, values: { fps: 58 } }
      ]
    });
  });

  it("exports one counter track per metric in microseconds", () => {
    const trace = capture().toChromeTrace("Scene");

    assert.equal(trace.displayTimeUnit, "ms");
    assert.deepEqual(trace.traceEvents, [
      { name: "process_name", ph: "M", pid: 1, tid: 1, args: { name: "Scene" } },
      { name: "FPS", ph: "C", ts: 0, pid: 1, tid: 1, args: { value: 60 } },
      { name: "Renderer / draw calls", ph: "C", ts: 0, pid: 1, tid: 1, args: { count: 12 } },
      { name: "FPS", ph: "C", ts: 250500, pid: 1, tid: 1, args: { value: 58 } }
    ]);
  });
});
