// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  captureFrames,
  type CapturedRuntime,
  type FrameCapture,
  type FrameRecordOptions
} from "#src/runtime/captureFrames.ts";

class FakeRuntime implements CapturedRuntime {
  readonly loop = { running: true };
  readonly log: string[] = [];
  stalledAt: number | null = null;
  readonly captures = {
    record: async(
      during: () => Promise<void>,
      options: FrameRecordOptions
    ): Promise<FrameCapture> => {
      this.log.push("start");
      const aborted = Promise.withResolvers<never>();
      const abort = (): void => {
        this.log.push("dispose");
        aborted.reject(options.signal.reason);
      };
      options.signal.addEventListener("abort", abort);
      try {
        await Promise.race([during(), aborted.promise]);
      }
      finally {
        options.signal.removeEventListener("abort", abort);
      }
      this.log.push("stop");

      return {
        toJSON: () => {
          return { version: 1 };
        }
      };
    }
  };

  frames(
    count: number
  ): Promise<void> {
    this.log.push(`frames ${count}`);

    return count === this.stalledAt ?
      Promise.withResolvers<void>().promise :
      Promise.resolve();
  }
}

describe("captureFrames", () => {
  test("warms up, then records the frames asked for", async() => {
    const runtime = new FakeRuntime();

    const capture = await captureFrames(runtime, { frames: 60, timeoutMs: 1_000 });

    assert.deepEqual(capture, { version: 1 });
    assert.deepEqual(runtime.log, ["frames 10", "start", "frames 60", "stop"]);
  });

  test("refuses while the editor is off screen", async() => {
    const hidden = new FakeRuntime();
    hidden.loop.running = false;

    await assert.rejects(captureFrames(hidden, { frames: 60, timeoutMs: 1_000 }), /not on screen/);
    assert.deepEqual(hidden.log, []);
  });

  test("drops its recording when the editor stops rendering", async() => {
    const runtime = new FakeRuntime();
    runtime.stalledAt = 60;

    await assert.rejects(captureFrames(runtime, { frames: 60, timeoutMs: 10 }), /stopped rendering/);
    assert.deepEqual(runtime.log, ["frames 10", "start", "frames 60", "dispose"]);
  });
});
