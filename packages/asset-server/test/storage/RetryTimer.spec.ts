// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { RetryTimer } from "#src/storage/RetryTimer.ts";

describe("RetryTimer", () => {
  test("doubles its delay up to a minute, and starts over once reset", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const retry = t.mock.fn(async() => undefined);
    const timer = new RetryTimer(retry);

    for (const seconds of [1, 2, 4, 8, 16, 32, 60, 60]) {
      retry.mock.resetCalls();
      timer.schedule();
      timer.schedule();
      t.mock.timers.tick((seconds * 1_000) - 1);
      assert.strictEqual(retry.mock.callCount(), 0, `${seconds} s`);
      t.mock.timers.tick(1);
      assert.strictEqual(retry.mock.callCount(), 1, `${seconds} s`);
    }

    retry.mock.resetCalls();
    timer.schedule();
    timer.reset();
    t.mock.timers.tick(60_000);
    assert.strictEqual(retry.mock.callCount(), 0);

    timer.schedule();
    t.mock.timers.tick(1_000);
    assert.strictEqual(retry.mock.callCount(), 1);
  });

  test("once closed, drops its pending retry and schedules none", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const retry = t.mock.fn(async() => undefined);
    const timer = new RetryTimer(retry);
    timer.schedule();

    timer.close();
    timer.schedule();
    t.mock.timers.tick(60_000);

    assert.strictEqual(retry.mock.callCount(), 0);
  });
});
