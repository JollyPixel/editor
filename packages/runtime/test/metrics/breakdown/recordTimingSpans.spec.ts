// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import {
  CaptureRecorder,
  StatsRecorder
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import { recordTimingSpans } from "../../../src/metrics/breakdown/recordTimingSpans.ts";
import { FakeTimingEntries } from "../../helpers/metrics/FakeTimingEntries.ts";

function setup() {
  const clock = {
    now: () => 0,
    epoch: () => 0
  };
  const captures = new CaptureRecorder(new StatsRecorder({ performance: clock }), { clock });
  const entries = new FakeTimingEntries();
  const release = recordTimingSpans(captures, entries);

  return { captures, entries, release };
}

describe("recordTimingSpans", () => {
  it("observes long frames and measures only while recording", () => {
    const { captures, entries } = setup();
    assert.equal(entries.observers.has("long-animation-frame"), false);

    captures.start({ origin: 0 });
    entries.emit("long-animation-frame", [{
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
        { startTime: 80, duration: 5 }
      ]
    }]);
    entries.emit("measure", [{ name: "editor:renderer", startTime: 1, duration: 3 }]);
    const capture = captures.stop();

    assert.equal(entries.observers.size, 0);
    assert.deepEqual(capture.spans, [
      { name: "Long frame", track: "Long frames", start: 5, duration: 90, args: { blocking: 40 } },
      {
        name: "FrameRequestCallback",
        track: "Long frames",
        start: 10,
        duration: 60,
        args: { invoker: "user-callback", source: "game.js" }
      },
      {
        name: "script",
        track: "Long frames",
        start: 80,
        duration: 5,
        args: { invoker: "", source: "" }
      },
      { name: "editor:renderer", track: "User Timing", start: 1, duration: 3, args: undefined }
    ]);
  });

  it("reads entries whose fields are getters", () => {
    const { captures, entries } = setup();
    class Entry {
      get name(): string {
        return "boot";
      }

      get startTime(): number {
        return 2;
      }

      get duration(): number {
        return 4;
      }
    }

    captures.start({ origin: 0 });
    entries.emit("measure", [new Entry()]);

    assert.deepEqual(captures.stop().spans, [
      { name: "boot", track: "User Timing", start: 2, duration: 4, args: undefined }
    ]);
  });

  it("stops observing once released", () => {
    const { captures, entries, release } = setup();
    captures.start();

    release();

    assert.equal(entries.observers.size, 0);
  });
});
