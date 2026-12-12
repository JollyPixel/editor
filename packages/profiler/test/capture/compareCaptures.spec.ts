// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { Capture } from "#src/capture/Capture.ts";
import { compareCaptures } from "#src/capture/compareCaptures.ts";

function frames(
  durations: readonly number[]
): Capture {
  return new Capture({
    startedAt: 0,
    metrics: [{ id: "calls", label: "Draw calls", unit: "count" }],
    samples: durations.map((duration, index) => {
      return { time: index * 250, values: { calls: duration * 10 } };
    }),
    frames: durations.map((duration, index) => {
      return { start: index * 20, duration };
    }),
    spans: []
  });
}

function jitter(
  base: number,
  count: number
): number[] {
  return Array.from({ length: count }, (_, index) => base + ((index % 5) * 0.2));
}

describe("compareCaptures", () => {
  it("reports a clear slowdown as outside noise", () => {
    const comparison = compareCaptures(frames(jitter(10, 40)), frames(jitter(14, 40)));

    assert.ok(comparison.frames !== null);
    assert.equal(comparison.frames.id, "frame");
    assert.equal(comparison.frames.unit, "ms");
    assert.ok(Math.abs(comparison.frames.meanChange - 4) < 1e-9);
    assert.ok(Math.abs(comparison.frames.p95Change - 4) < 1e-9);
    assert.equal(comparison.frames.withinNoise, false);
    assert.equal(comparison.metrics[0].id, "calls");
    assert.equal(comparison.metrics[0].withinNoise, false);
  });

  it("keeps the same distribution within noise", () => {
    const comparison = compareCaptures(frames(jitter(10, 40)), frames(jitter(10, 40).toReversed()));

    assert.equal(comparison.frames?.meanChange, 0);
    assert.equal(comparison.frames?.withinNoise, true);
  });

  it("keeps a change smaller than 2% within noise even when consistent", () => {
    const comparison = compareCaptures(frames(jitter(10, 200)), frames(jitter(10.1, 200)));

    assert.equal(comparison.frames?.withinNoise, true);
  });

  it("calls too few samples within noise", () => {
    const comparison = compareCaptures(frames([10, 10, 10]), frames([30, 30, 30]));

    assert.equal(comparison.frames?.withinNoise, true);
  });

  it("compares only metrics both captures recorded", () => {
    const empty = new Capture({ startedAt: 0, metrics: [], samples: [], frames: [], spans: [] });
    const comparison = compareCaptures(empty, frames([10]));

    assert.equal(comparison.frames, null);
    assert.deepEqual(comparison.metrics, []);
  });
});
