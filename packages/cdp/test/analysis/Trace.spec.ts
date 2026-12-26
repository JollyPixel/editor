// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TimeWindow } from "../../src/analysis/TimeWindow.ts";
import { Trace } from "../../src/analysis/Trace.ts";
import { writeTempJson } from "../helpers/writeTempJson.ts";

// CONSTANTS
const kMainThread = 1;
const kWorkerThread = 2;
const kMainThreadName = {
  ...span("thread_name", kMainThread, 0, 0),
  ph: "M",
  args: { name: "CrRendererMain" }
};

describe("Trace", () => {
  test("counts each main-thread GC pause once and skips background and worker GC", (t) => {
    const trace = Trace.read(writeTempJson(t, "trace.json", {
      traceEvents: [
        kMainThreadName,
        span("V8.GC_MARK_COMPACTOR", kMainThread, 1_000, 4_000),
        span("MajorGC", kMainThread, 1_000, 5_000),
        span("V8.GC_MC_INCREMENTAL", kMainThread, 2_000, 1_000),
        span("MinorGC", kMainThread, 10_000, 1_000),
        span("V8.GC_SCAVENGER", kMainThread, 20_000, 2_000),
        span("V8.GC_MINOR_MS", kMainThread, 25_000, 1_000),
        span("V8.GC_SCAVENGER_BACKGROUND_SCAVENGE_PARALLEL", kMainThread, 30_000, 3_000),
        span("MinorGC", kWorkerThread, 40_000, 4_000)
      ]
    }));

    assert.deepEqual(trace.garbageCollections(), {
      minor: { count: 3, ms: 4 },
      major: { count: 1, ms: 5 }
    });
  });

  test("charges nested spans to their own self time and top-level spans to busy time", () => {
    const trace = Trace.parse(JSON.stringify([
      kMainThreadName,
      span("Layout", kMainThread, 3_000, 3_000),
      span("FunctionCall", kMainThread, 2_000, 5_000),
      span("RunTask", kMainThread, 0, 10_000),
      span("RunTask", kMainThread, 10_000, 1_000),
      span("RunTask", kWorkerThread, 0, 50_000)
    ]));
    const main = trace.threadRunning(kMainThreadName);

    assert.deepEqual(Array.from(trace.threads(), ({ name }) => name), ["CrRendererMain", "?"]);
    assert.deepEqual(trace.threadRunning({ ...kMainThreadName, tid: 3 }).spans, []);
    assert.equal(main.busy(), 11_000);
    assert.deepEqual(
      main.selfTimes().top(3).map(({ key, total }) => [key, total]),
      [["RunTask", 6_000], ["Layout", 3_000], ["FunctionCall", 2_000]]
    );
    assert.equal(main.selfTimes().top(1).length, 1);
    assert.deepEqual(
      main.spansStartingWithin(TimeWindow.following(2_000, 1)).map(({ name }) => name),
      ["FunctionCall", "Layout"]
    );
  });

  test("compares spans that nest or partly overlap", () => {
    const [task, call, late] = new Trace([
      span("RunTask", kMainThread, 0, 10),
      span("FunctionCall", kMainThread, 2, 8),
      span("Late", kMainThread, 5, 6)
    ]).threadRunning(kMainThreadName).spans;

    assert.deepEqual(
      [task.contains(call), task.contains(late), call.contains(task)],
      [true, false, false]
    );
    assert.deepEqual([call.overlap(late), late.overlap(call)], [5, 5]);
  });
});

function span(
  name: string,
  tid: number,
  ts: number,
  dur: number
) {
  return {
    name,
    cat: name.startsWith("V8.GC_") ? "disabled-by-default-v8.gc" : "v8",
    ph: "X",
    ts,
    dur,
    pid: 1,
    tid
  };
}
