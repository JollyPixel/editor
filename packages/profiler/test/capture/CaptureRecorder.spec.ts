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
        group: "Renderer",
        better: undefined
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

  it("records every frame", () => {
    const clock = new FakeClock();
    const stats = new StatsRecorder({ performance: clock });
    const capture = new CaptureRecorder(stats, { clock });

    clock.time = 100;
    capture.start();
    frame(stats, clock, 16);
    frame(stats, clock, 20);

    assert.deepEqual(capture.stop().frames, [
      { start: 0, duration: 16 },
      { start: 16, duration: 20 }
    ]);
  });

  it("keeps spans relative to the origin and drops those before it", () => {
    const clock = new FakeClock();
    const capture = new CaptureRecorder(new StatsRecorder({ performance: clock }), { clock });
    capture.span({ name: "idle", start: 0, duration: 1 });

    clock.time = 50;
    capture.start();
    capture.span({ name: "early", start: 40, duration: 5 });
    capture.span({ name: "task", track: "Long frames", start: 60, duration: 80 });
    capture.span({
      name: "script",
      track: "Long frames",
      start: 70,
      duration: 30,
      args: { source: "a.js" }
    });

    assert.deepEqual(capture.stop().spans, [
      { name: "task", track: "Long frames", start: 10, duration: 80, args: undefined },
      { name: "script", track: "Long frames", start: 20, duration: 30, args: { source: "a.js" } }
    ]);
  });

  it("tells span listeners each span it keeps, in clock time", () => {
    const clock = new FakeClock();
    const capture = new CaptureRecorder(new StatsRecorder({ performance: clock }), { clock });
    const heard: string[] = [];
    const unsubscribe = capture.subscribeSpans((span) => heard.push(`${span.name}@${span.start}`));
    capture.span({ name: "idle", start: 0, duration: 1 });

    clock.time = 50;
    capture.start();
    capture.span({ name: "early", start: 40, duration: 5 });
    capture.span({ name: "pass", start: 60, duration: 2 });
    unsubscribe();
    capture.span({ name: "after", start: 70, duration: 2 });

    assert.deepEqual(heard, ["pass@60"]);
  });

  it("starts from an earlier origin, such as page load", () => {
    const clock = new FakeClock();
    const capture = new CaptureRecorder(new StatsRecorder({ performance: clock }), { clock });

    clock.time = 300;
    capture.start({ origin: 0 });
    capture.span({ name: "boot:load", start: 120, duration: 100 });

    assert.equal(capture.elapsed, 300);
    const result = capture.stop();
    assert.equal(result.startedAt, Date.UTC(2026, 11, 12));
    assert.equal(result.spans[0].start, 120);
  });

  it("describes the direction of a metric", () => {
    const clock = new FakeClock();
    const stats = new StatsRecorder({ performance: clock, refreshInterval: 100 });
    const capture = new CaptureRecorder(stats, { clock });

    capture.start();
    frame(stats, clock, 100);

    assert.equal(capture.stop().metrics.find((metric) => metric.id === "fps")?.better, "higher");
  });

  it("tells subscribers when a recording starts and stops", () => {
    const capture = new CaptureRecorder(new StatsRecorder());
    const changes: boolean[] = [];
    const unsubscribe = capture.subscribe((recording) => changes.push(recording));

    capture.start();
    capture.start();
    capture.stop();
    capture.start();
    capture.dispose();
    unsubscribe();
    capture.start();

    assert.deepEqual(changes, [true, false, true, false]);
  });

  it("holds what whileRecording acquires for as long as a recording runs", () => {
    const capture = new CaptureRecorder(new StatsRecorder());
    const events: string[] = [];
    capture.start();
    const release = capture.whileRecording(() => {
      events.push("acquire");

      return () => events.push("release");
    });

    capture.stop();
    capture.start();
    release();
    capture.stop();
    capture.start();

    assert.deepEqual(events, ["acquire", "release", "acquire", "release"]);
  });

  it("records while the promise it is given runs", async() => {
    const clock = new FakeClock();
    const stats = new StatsRecorder({ performance: clock });
    const capture = new CaptureRecorder(stats, { clock });

    const result = await capture.record(async() => {
      frame(stats, clock, 16);
      frame(stats, clock, 20);
    });

    assert.equal(capture.recording, false);
    assert.deepEqual(result.frames.map((recorded) => recorded.duration), [16, 20]);
  });

  it("refuses while a capture records, and drops its recording when it fails or aborts", async() => {
    const capture = new CaptureRecorder(new StatsRecorder());
    const changes: boolean[] = [];
    capture.subscribe((recording) => changes.push(recording));
    const aborting = new AbortController();

    capture.start();
    await assert.rejects(capture.record(() => Promise.resolve()), /already records/);
    capture.stop();
    await assert.rejects(capture.record(() => Promise.reject(new Error("Lost"))), /Lost/);
    const aborted = capture.record(() => Promise.withResolvers<void>().promise, {
      signal: aborting.signal
    });
    aborting.abort(new Error("Too slow"));
    await assert.rejects(aborted, /Too slow/);
    await assert.rejects(capture.record(() => Promise.resolve(), { signal: aborting.signal }), /Too slow/);
    const stopped = capture.record(async() => {
      capture.stop();
    });
    await assert.rejects(stopped, /stopped before its end/);

    assert.equal(capture.recording, false);
    assert.deepEqual(changes, [true, false, true, false, true, false, true, false]);
  });
});
