// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test,
  type TestContext
} from "node:test";

// Import Internal Dependencies
import { watchGamepadActivity } from "../../src/session/watchGamepadActivity.ts";
import { createRuntime } from "../helpers/createRuntime.ts";

function startAsleep(
  t: TestContext,
  connectedGamepads: number
) {
  const polls = new Map<number, FrameRequestCallback>();
  let nextId = 1;
  t.mock.method(window, "requestAnimationFrame", (poll: FrameRequestCallback) => {
    polls.set(nextId, poll);

    return nextId++;
  });
  t.mock.method(window, "cancelAnimationFrame", (id: number) => void polls.delete(id));
  const { runtime, world, source } = createRuntime(t, {
    renderOnDemand: true,
    loop: { idleDelay: 0 }
  });
  const { gamepad } = world.input;
  gamepad.connectedGamepads = connectedGamepads;
  function sleep(): void {
    source.run([16, 16]);
    assert.equal(runtime.loop.sleeping, true);
  }
  runtime.start();
  assert.equal(polls.size, 0);
  sleep();

  return {
    runtime,
    gamepad,
    polls,
    sleep,
    poll(): void {
      const pending = [...polls.values()];
      polls.clear();
      for (const callback of pending) {
        callback(0);
      }
    }
  };
}

describe("watchGamepadActivity", () => {
  test("polls a connected gamepad while asleep and wakes once it is held", (t) => {
    const { runtime, gamepad, polls, poll } = startAsleep(t, 1);

    poll();
    poll();
    assert.equal(gamepad.samples, 2);
    assert.equal(runtime.loop.sleeping, true);

    gamepad.wasActive = true;
    poll();
    assert.equal(gamepad.samples, 3);
    assert.equal(runtime.loop.sleeping, false);
    assert.equal(polls.size, 0);
  });

  test("stops polling without a gamepad until one connects", (t) => {
    const { runtime, gamepad, polls, poll } = startAsleep(t, 0);

    poll();
    assert.equal(gamepad.samples, 0);
    assert.equal(polls.size, 0);

    window.dispatchEvent(new window.Event("gamepadconnected"));
    assert.equal(runtime.loop.sleeping, false);
  });

  test("cancels its poll when the loop wakes or stops", (t) => {
    const { runtime, polls, sleep } = startAsleep(t, 1);
    assert.equal(polls.size, 1);
    runtime.loop.invalidate();
    assert.equal(polls.size, 0);

    sleep();
    runtime.loop.stop();
    assert.equal(polls.size, 0);

    runtime.stop();
    runtime.start();
    sleep();
    assert.equal(polls.size, 1);
  });

  test("cancels its poll when aborted while the loop sleeps", (t) => {
    const { runtime, gamepad, polls, sleep } = startAsleep(t, 1);
    const activity = new AbortController();
    watchGamepadActivity(gamepad, runtime.loop, window, activity.signal);
    runtime.loop.invalidate();
    sleep();
    assert.equal(polls.size, 2);

    activity.abort();
    assert.equal(polls.size, 1);
  });
});
