// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  Capture,
  type CaptureSpanData
} from "#src/capture/Capture.ts";
import type { MetricDefinition } from "#src/metrics/MetricDefinition.ts";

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
    ],
    frames: [],
    spans: []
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
      ],
      frames: [],
      spans: []
    }), /time order/);
  });

  it("copies its input", () => {
    const values = { fps: 60 };
    const result = new Capture({
      startedAt: 0,
      metrics: [{ id: "fps", label: "FPS" }],
      samples: [{ time: 0, values }],
      frames: [],
      spans: []
    });
    values.fps = 1;

    assert.equal(result.samples[0].values.fps, 60);
    assert.ok(Object.isFrozen(result.samples[0].values));
  });

  it("keeps only the captured fields of a metric definition", () => {
    const definition: MetricDefinition = {
      id: "heap",
      label: "Heap",
      unit: "bytes",
      max: 4,
      sample: () => 1
    };
    const result = new Capture({
      startedAt: 0,
      metrics: [definition],
      samples: [],
      frames: [],
      spans: []
    });

    assert.deepEqual(Object.keys(result.metrics[0]), ["id", "label", "unit", "group", "better"]);
  });

  it("serializes to versioned JSON with an ISO start", () => {
    assert.deepEqual(JSON.parse(JSON.stringify(capture())), {
      version: 1,
      startedAt: "2026-12-12T10:00:00.000Z",
      metrics: [
        { id: "fps", label: "FPS" },
        { id: "calls", label: "draw calls", unit: "count", group: "Renderer" }
      ],
      samples: [
        { time: 0, values: { fps: 60, calls: 12 } },
        { time: 250.5, values: { fps: 58 } }
      ],
      frames: [],
      spans: []
    });
  });

  it("exports one counter track per metric in microseconds", () => {
    const trace = capture().toChromeTrace("Scene");

    assert.equal(trace.displayTimeUnit, "ms");
    assert.deepEqual(trace.traceEvents, [
      { name: "process_name", ph: "M", pid: 1, tid: 1, args: { name: "Scene" } },
      { name: "thread_name", ph: "M", pid: 1, tid: 1, args: { name: "Metrics" } },
      { name: "FPS", ph: "C", ts: 0, pid: 1, tid: 1, args: { value: 60 } },
      { name: "Renderer / draw calls", ph: "C", ts: 0, pid: 1, tid: 1, args: { count: 12 } },
      { name: "FPS", ph: "C", ts: 250500, pid: 1, tid: 1, args: { value: 58 } }
    ]);
  });

  it("exports frames and spans as complete events, one thread per track", () => {
    const result = new Capture({
      startedAt: 0,
      metrics: [],
      samples: [],
      frames: [
        { start: 16.5, duration: 16 },
        { start: 0, duration: 16.5 }
      ],
      spans: [
        { name: "Scene", track: "Passes", start: 1, duration: 4, args: { gpu: 2 } }
      ]
    });

    assert.deepEqual(result.toChromeTrace().traceEvents.slice(1), [
      { name: "thread_name", ph: "M", pid: 1, tid: 2, args: { name: "Frames" } },
      { name: "Frame", ph: "X", ts: 0, dur: 16500, pid: 1, tid: 2 },
      { name: "Frame", ph: "X", ts: 16500, dur: 16000, pid: 1, tid: 2 },
      { name: "thread_name", ph: "M", pid: 1, tid: 3, args: { name: "Passes" } },
      { name: "Scene", ph: "X", ts: 1000, dur: 4000, pid: 1, tid: 3, args: { gpu: 2 } }
    ]);
  });

  it("puts a span without a track on the main track", () => {
    const result = new Capture({
      startedAt: 0,
      metrics: [],
      samples: [],
      frames: [],
      spans: [{ name: "load", start: 2, duration: 3 }]
    });

    assert.deepEqual(result.spans, [{ name: "load", track: "Main", start: 2, duration: 3, args: undefined }]);
    assert.equal(result.duration, 5);
  });

  it("rejects invalid spans and frames", () => {
    function build(
      spans: CaptureSpanData[]
    ): Capture {
      return new Capture({ startedAt: 0, metrics: [], samples: [], frames: [], spans });
    }

    assert.throws(() => build([{ name: "a", start: -1, duration: 1 }]), /start/);
    assert.throws(() => build([{ name: "a", start: 0, duration: Number.NaN }]), /duration/);
    assert.throws(
      () => new Capture({
        startedAt: 0,
        metrics: [],
        samples: [],
        frames: [{ start: 0, duration: -1 }],
        spans: []
      }),
      /frame 0 must have a finite duration/
    );
  });

  it("lists the slowest spans, frames left out", () => {
    const result = new Capture({
      startedAt: 0,
      metrics: [],
      samples: [],
      frames: [{ start: 0, duration: 50 }],
      spans: [
        { name: "shadow", track: "Passes", start: 0, duration: 3 },
        { name: "scene", track: "Passes", start: 3, duration: 9 },
        { name: "script", start: 0, duration: 6 }
      ]
    });

    assert.deepEqual(result.slowestSpans(2).map((span) => span.name), ["scene", "script"]);
    assert.deepEqual(result.slowestSpans(5, "Passes").map((span) => span.name), ["scene", "shadow"]);
  });

  it("summarizes metrics toward their worse direction, and frames", () => {
    const result = new Capture({
      startedAt: 0,
      metrics: [
        { id: "fps", label: "FPS", better: "higher" },
        { id: "calls", label: "Draw calls" },
        { id: "unused", label: "Unused" }
      ],
      samples: Array.from({ length: 20 }, (_, index) => {
        return { time: index * 250, values: { fps: 60 - index, calls: index + 1 } };
      }),
      frames: [10, 20, 30, 40].map((duration, index) => {
        return { start: index * 50, duration };
      }),
      spans: []
    });
    const summary = result.summary();

    assert.deepEqual(summary.metrics.fps, { mean: 50.5, p95: 42, worst: 41, count: 20 });
    assert.deepEqual(summary.metrics.calls, { mean: 10.5, p95: 19, worst: 20, count: 20 });
    assert.equal(summary.metrics.unused, undefined);
    assert.deepEqual(summary.frames, { mean: 25, p95: 40, worst: 40, count: 4 });
    assert.equal(summary.duration, 4750);
  });
});
