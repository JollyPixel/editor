// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import { StatsRecorder } from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type { TimingEntryType } from "../../../src/metrics/breakdown/TimingEntries.ts";
import {
  EventLoopMetrics,
  type EventLoopMetricsLoop,
  type LoopPause
} from "../../../src/metrics/breakdown/EventLoopMetrics.ts";
import { FakeTimingEntries } from "../../helpers/metrics/FakeTimingEntries.ts";

class FakeLoop implements EventLoopMetricsLoop {
  readonly listeners = new Set<{ event: LoopPause; listener: () => void; }>();

  on(
    event: LoopPause,
    listener: () => void
  ): void {
    this.listeners.add({ event, listener });
  }

  off(
    event: LoopPause,
    listener: () => void
  ): void {
    for (const entry of this.listeners) {
      if (entry.event === event && entry.listener === listener) {
        this.listeners.delete(entry);
      }
    }
  }

  emit(
    event: LoopPause
  ): void {
    for (const entry of this.listeners) {
      if (entry.event === event) {
        entry.listener();
      }
    }
  }
}

function setup(
  supported?: Iterable<TimingEntryType>
) {
  let now = 0;
  const stats = new StatsRecorder({ performance: { now: () => now }, refreshInterval: 100 });
  const loop = new FakeLoop();
  const entries = new FakeTimingEntries(supported);
  const metrics = new EventLoopMetrics({ stats, loop }, entries);

  return {
    stats,
    loop,
    entries,
    metrics,
    frame(gap: number, duration: number): void {
      now += gap;
      stats.begin();
      now += duration;
      stats.end();
    }
  };
}

describe("EventLoopMetrics", () => {
  it("averages the time between frames, ignoring loop pauses", () => {
    const { stats, loop, frame } = setup();

    frame(0, 10);
    frame(6, 10);
    frame(2, 10);
    loop.emit("sleep");
    frame(500, 10);
    frame(4, 80);

    assert.equal(stats.snapshot().frameGap, 4);
  });

  it("reports the longest input delay per flush, then 0", () => {
    const { stats, entries, frame } = setup();

    entries.emit("event", [
      { name: "pointerdown", startTime: 10, processingStart: 18 },
      { name: "keydown", startTime: 20, processingStart: 50 },
      { name: "broken" }
    ]);
    frame(0, 100);
    assert.equal(stats.snapshot().inputDelay, 30);
    frame(0, 100);
    assert.equal(stats.snapshot().inputDelay, 0);
  });

  it("leaves input delay out where event timing is unsupported", () => {
    const { stats } = setup(["measure"]);

    assert.equal(stats.definitions.some((definition) => definition.id === "inputDelay"), false);
    assert.equal(stats.definitions.some((definition) => definition.id === "frameGap"), true);
  });

  it("stops observing and removes its metrics once disposed", () => {
    const { stats, entries, loop, metrics } = setup();

    metrics.dispose();

    assert.equal(entries.observers.size, 0);
    assert.equal(loop.listeners.size, 0);
    assert.equal(stats.definitions.some((definition) => definition.id === "frameGap"), false);
  });
});
