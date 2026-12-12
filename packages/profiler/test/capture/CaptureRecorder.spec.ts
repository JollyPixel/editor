// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { CaptureRecorder } from "#src/capture/CaptureRecorder.ts";
import { StatsRecorder } from "#src/metrics/StatsRecorder.ts";

class FakeClock {
  time = 0;

  now(): number {
    return this.time;
  }

  epoch(): number {
    return Date.UTC(2026, 11, 12) + this.time;
  }
}

function frame(
  recorder: StatsRecorder,
  clock: FakeClock,
  duration: number
): void {
  recorder.begin();
  clock.time += duration;
  recorder.end();
}

describe("CaptureRecorder", () => {
  it("reports the elapsed time and sample count while recording", () => {
    const clock = new FakeClock();
    const stats = new StatsRecorder({
      performance: clock,
      refreshInterval: 100
    });
    const capture = new CaptureRecorder(stats, { clock });
    assert.equal(capture.elapsed, 0);
    assert.equal(capture.sampleCount, 0);

    capture.start();
    frame(stats, clock, 50);
    frame(stats, clock, 60);
    frame(stats, clock, 100);
    assert.equal(capture.elapsed, 210);
    assert.equal(capture.sampleCount, 2);

    capture.stop();
    assert.equal(capture.elapsed, 0);
    assert.equal(capture.sampleCount, 0);
  });

  it("records one sample per refresh window until stopped", () => {
    const clock = new FakeClock();
    const stats = new StatsRecorder({
      performance: clock,
      refreshInterval: 100
    });
    let calls = 12;
    stats.addMetric({
      id: "calls",
      label: "draw calls",
      group: "Renderer",
      unit: "count",
      sample: () => calls
    });
    const capture = new CaptureRecorder(stats, { clock });

    capture.start();
    assert.equal(capture.recording, true);
    frame(stats, clock, 50);
    frame(stats, clock, 60);
    calls = 30;
    frame(stats, clock, 100);
    const result = capture.stop();
    frame(stats, clock, 100);

    assert.equal(capture.recording, false);
    assert.equal(result.startedAt, Date.UTC(2026, 11, 12));
    assert.deepEqual(result.samples.map((sample) => sample.time), [110, 210]);
    assert.deepEqual(result.samples.map((sample) => sample.values.calls), [12, 30]);
    assert.equal(result.duration, 210);
    assert.deepEqual(
      result.metrics.find((metric) => metric.id === "calls"),
      {
        id: "calls",
        label: "draw calls",
        unit: "count",
        group: "Renderer"
      }
    );
  });

  it("describes a metric registered while recording", () => {
    const clock = new FakeClock();
    const stats = new StatsRecorder({
      performance: clock,
      refreshInterval: 100
    });
    const capture = new CaptureRecorder(stats, { clock });

    capture.start();
    frame(stats, clock, 100);
    stats.addMetric({ id: "chunks", label: "chunks", sample: () => 4 });
    frame(stats, clock, 100);

    const result = capture.stop();
    assert.ok(result.metrics.some((metric) => metric.id === "chunks"));
    assert.equal(result.samples[0].values.chunks, undefined);
    assert.equal(result.samples[1].values.chunks, 4);
  });

  it("refuses to stop without a recording", () => {
    const capture = new CaptureRecorder(new StatsRecorder());

    assert.throws(() => capture.stop(), /No capture is recording/);
  });

  it("keeps the first recording when started twice", () => {
    const clock = new FakeClock();
    const stats = new StatsRecorder({
      performance: clock,
      refreshInterval: 100
    });
    const capture = new CaptureRecorder(stats, { clock });

    capture.start();
    frame(stats, clock, 100);
    capture.start();
    frame(stats, clock, 100);

    assert.equal(capture.stop().samples.length, 2);
  });
});
