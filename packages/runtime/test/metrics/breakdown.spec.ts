// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test,
  type TestContext
} from "node:test";

// Import Third-party Dependencies
import {
  CaptureRecorder,
  StatsRecorder
} from "@jolly-pixel/profiler";
import {
  GameLoop,
  ManualFrameSource
} from "@jolly-pixel/loop";

// Import Internal Dependencies
import { EventLoopMetrics } from "../../src/metrics/breakdown/EventLoopMetrics.ts";
import { recordTimingSpans } from "../../src/metrics/breakdown/recordTimingSpans.ts";
import { createRuntime } from "../helpers/createRuntime.ts";
import { fakeObservers } from "../helpers/fakeObservers.ts";

function createEntries(
  t: TestContext,
  types = ["long-animation-frame", "event", "measure"]
) {
  const observers = fakeObservers(t, globalThis, "PerformanceObserver", types);

  return {
    observers,
    emit(type: string, ...entries: unknown[]): void {
      const observer = [...observers].find(({ options }) => Reflect.get(options, "type") === type);
      assert.ok(observer, `no ${type} observer`);
      observer.notify(...entries);
    }
  };
}

describe("EventLoopMetrics", () => {
  function setup(t: TestContext, types?: string[]) {
    let now = 0;
    const entries = createEntries(t, types);
    const stats = new StatsRecorder({ performance: { now: () => now }, refreshInterval: 100 });
    const loop = new GameLoop({ source: new ManualFrameSource() });
    const metrics = new EventLoopMetrics({ stats, loop });

    return {
      ...entries,
      stats,
      loop,
      metrics,
      frame(gap: number, duration: number): void {
        now += gap;
        stats.begin();
        now += duration;
        stats.end();
      }
    };
  }

  for (const pause of ["sleep", "wake", "start"] as const) {
    test(`averages the time between frames, ignoring a pause ended by ${pause}`, (t) => {
      const { stats, loop, frame } = setup(t);
      frame(0, 10);
      frame(6, 10);
      frame(2, 10);
      loop.emit(pause);
      frame(500, 10);
      assert.equal(stats.snapshot().frameGap, 4);

      frame(7, 100);
      assert.equal(stats.snapshot().frameGap, 7);
    });
  }

  test("reports the longest input delay per flush, then 0", (t) => {
    const { observers, stats, emit, frame } = setup(t);
    assert.deepEqual([...observers].map(({ options }) => options), [
      { type: "event", buffered: false, durationThreshold: 16 }
    ]);

    emit(
      "event",
      { startTime: 10, processingStart: 18 },
      { startTime: 20, processingStart: 50 },
      { startTime: 20, processingStart: 21 },
      { startTime: 10 },
      { startTime: NaN, processingStart: 90 },
      null
    );
    for (const expected of [30, 0]) {
      frame(0, 100);
      assert.equal(stats.snapshot().inputDelay, expected);
    }
  });

  test("removes its metrics once disposed, and leaves input delay out where unsupported", (t) => {
    const { stats, loop, metrics, observers } = setup(t);
    function ids(): string[] {
      return stats.definitions.map(({ id }) => id).filter((id) => /frameGap|inputDelay/.test(id));
    }
    assert.deepEqual(ids(), ["frameGap", "inputDelay"]);
    metrics.dispose();
    assert.deepEqual(ids(), []);
    assert.equal(observers.size, 0);
    assert.equal(loop.listenerCount("sleep"), 0);

    fakeObservers(t, globalThis, "PerformanceObserver", ["measure"]);
    new EventLoopMetrics({ stats, loop });
    assert.deepEqual(ids(), ["frameGap"]);
  });
});

describe("recordTimingSpans", () => {
  function setup(t: TestContext, types?: string[]) {
    const entries = createEntries(t, types);
    const clock = { now: () => 0, epoch: () => 0 };
    const captures = new CaptureRecorder(new StatsRecorder({ performance: clock }), { clock });

    return { ...entries, captures, release: recordTimingSpans(captures) };
  }

  test("records long frames, their scripts and measures", (t) => {
    const { observers, captures, emit } = setup(t);
    assert.equal(observers.size, 0);
    class Measure {
      get name() {
        return "boot";
      }

      get startTime() {
        return 1;
      }

      get duration() {
        return 3;
      }
    }

    captures.start({ origin: 0 });
    assert.deepEqual([...observers].map(({ options }) => options), [
      { type: "long-animation-frame", buffered: false },
      { type: "measure", buffered: true }
    ]);
    emit("long-animation-frame", {
      startTime: 5,
      duration: 90,
      blockingDuration: 40,
      scripts: [
        {
          invoker: "FrameRequestCallback",
          invokerType: "user-callback",
          sourceURL: "game.js",
          startTime: 10,
          duration: 60
        },
        { startTime: 80, duration: 5 },
        { startTime: 80 }
      ]
    }, { startTime: 95, duration: 50 }, { startTime: 1 });
    emit("measure", new Measure(), { name: "broken", startTime: 1 });

    const track = "Long frames";
    assert.deepEqual(captures.stop().spans, [
      { name: "Long frame", track, start: 5, duration: 90, args: { blocking: 40 } },
      {
        name: "FrameRequestCallback",
        track,
        start: 10,
        duration: 60,
        args: { invoker: "user-callback", source: "game.js" }
      },
      { name: "script", track, start: 80, duration: 5, args: { invoker: "", source: "" } },
      { name: "Long frame", track, start: 95, duration: 50, args: { blocking: 0 } },
      { name: "boot", track: "User Timing", start: 1, duration: 3, args: undefined }
    ]);
    assert.equal(observers.size, 0);
  });

  test("observes only supported entries, until released", (t) => {
    const { observers, captures, release } = setup(t, ["measure"]);
    captures.start();
    assert.equal(observers.size, 1);

    release();
    assert.equal(observers.size, 0);
  });

  test("the runtime feeds both, from page load with bootCapture", (t) => {
    t.mock.method(performance, "now", () => 5000);
    const { observers } = createEntries(t);
    const { runtime } = createRuntime(t, { bootCapture: true });
    assert.equal(runtime.captures.recording, true);
    assert.equal(runtime.captures.elapsed, 5000);
    assert.equal(observers.size, 3);

    runtime.dispose();
    assert.equal(runtime.captures.recording, false);
    assert.equal(observers.size, 0);
    assert.equal(createRuntime(t).runtime.captures.recording, false);
  });
});
