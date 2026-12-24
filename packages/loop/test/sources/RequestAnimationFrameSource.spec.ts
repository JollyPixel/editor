// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  GameLoop,
  RequestAnimationFrameSource
} from "../../src/index.ts";

function harness() {
  const pending = new Map<number, (now: number) => void>();
  const cancelled: number[] = [];
  let lastHandle = 0;
  let now = 0;
  const options = {
    requestAnimationFrame(this: unknown, callback: (now: number) => void) {
      assert.equal(this, globalThis);
      pending.set(++lastHandle, callback);

      return lastHandle;
    },
    cancelAnimationFrame(this: unknown, handle: number) {
      assert.equal(this, globalThis);
      cancelled.push(handle);
      pending.delete(handle);
    }
  };

  return {
    options,
    source: new RequestAnimationFrameSource(options),
    pending,
    cancelled,
    flush() {
      now += 16;
      for (const [handle, callback] of [...pending]) {
        pending.delete(handle);
        callback(now);
      }
    }
  };
}

describe("Loop.RequestAnimationFrameSource", () => {
  test("throws when either animation frame function is unavailable", () => {
    const { options } = harness();

    for (const name of ["requestAnimationFrame", "cancelAnimationFrame"] as const) {
      assert.throws(
        () => new RequestAnimationFrameSource({ ...options, [name]: undefined }),
        { name: "TypeError", message: /is unavailable/ }
      );
    }
  });

  test("drives a GameLoop by default, through the global functions", (context) => {
    const { options, pending, flush } = harness();
    Object.assign(globalThis, options);
    context.after(() => {
      Reflect.deleteProperty(globalThis, "requestAnimationFrame");
      Reflect.deleteProperty(globalThis, "cancelAnimationFrame");
    });
    const loop = new GameLoop();

    loop.start();
    flush();
    flush();
    assert.equal(loop.scheduler.elapsed, 16);

    loop.stop();
    assert.equal(pending.size, 0);
  });

  test("reschedules itself every frame until stop() cancels the pending handle", () => {
    const { source, pending, cancelled, flush } = harness();
    const times: number[] = [];

    source.start((now) => times.push(now));
    assert.equal(source.running, true);
    flush();
    flush();
    assert.equal(pending.size, 1);

    source.stop();
    source.stop();
    flush();
    assert.equal(source.running, false);
    assert.deepEqual(times, [16, 32]);
    assert.deepEqual(cancelled, [3]);
  });

  test("start() twice leaks no handle", () => {
    const { source, pending, cancelled } = harness();

    source.start(() => void 0);
    source.start(() => void 0);

    assert.deepEqual([...pending.keys()], [2]);
    assert.deepEqual(cancelled, [1]);
  });

  test("a throwing callback does not kill the loop", () => {
    const { source, pending, flush } = harness();
    source.start(() => {
      throw new Error("host blew up");
    });

    assert.throws(flush, /host blew up/);
    assert.throws(flush, /host blew up/);
    assert.equal(pending.size, 1);
  });
});
