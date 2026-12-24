// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  GameLoop,
  ManualFrameSource,
  type GameLoopOptions
} from "../src/index.ts";

function startLoop(
  options: GameLoopOptions = {},
  onFrame: (loop: GameLoop) => void = () => undefined
) {
  const source = new ManualFrameSource();
  const loop = new GameLoop({
    source,
    keepAlive: () => false,
    ...options
  });
  const frames: number[] = [];
  const renders: number[] = [];
  const events: string[] = [];
  loop.on("wake", () => events.push("wake"));
  loop.on("sleep", () => events.push("sleep"));
  loop.start({
    frame: (_schedule, now) => {
      frames.push(now);
      onFrame(loop);
    },
    update: (renderDelta) => renders.push(renderDelta)
  });

  return {
    source,
    loop,
    frames,
    renders,
    events,
    stepWhileRunning(count: number, deltaMs = 16) {
      for (let index = 0; index < count && source.running; index++) {
        source.step(deltaMs);
      }
    }
  };
}

describe("Loop.GameLoop on demand", () => {
  test("rejects out of range trailingRenders and idleDelay", () => {
    const invalid: [GameLoopOptions, string][] = [
      [{ trailingRenders: -1 }, "trailingRenders must be an integer >= 0, got -1"],
      [{ trailingRenders: 1.5 }, "trailingRenders must be an integer >= 0, got 1.5"],
      [{ idleDelay: -1 }, "idleDelay must be a finite number >= 0, got -1"],
      [{ idleDelay: Infinity }, "idleDelay must be a finite number >= 0, got Infinity"]
    ];

    for (const [options, message] of invalid) {
      assert.throws(() => new GameLoop(options), { name: "RangeError", message });
    }
  });

  test("never sleeps without a keepAlive option", () => {
    const { loop, frames, stepWhileRunning } = startLoop({ keepAlive: undefined });

    stepWhileRunning(20);

    assert.equal(frames.length, 21);
    assert.equal(loop.sleeping, false);
  });

  test("sleeps after the first render and two trailing renders", () => {
    const { source, loop, frames, events, stepWhileRunning } = startLoop();

    stepWhileRunning(10);

    assert.deepEqual(frames, [0, 16, 32]);
    assert.deepEqual([loop.sleeping, loop.running, source.running], [true, true, false]);
    assert.deepEqual(events, ["sleep"]);
  });

  test("stays awake for idleDelay after the last invalidation", () => {
    const options = { trailingRenders: 0, idleDelay: 100 };
    const idle = startLoop(options);
    const invalidated = startLoop(options);

    idle.stepWhileRunning(20);
    invalidated.stepWhileRunning(4);
    invalidated.loop.invalidate();
    invalidated.stepWhileRunning(20);

    assert.equal(idle.frames.at(-1), 112);
    assert.equal(invalidated.frames.at(-1), 192);
    assert.deepEqual(invalidated.events, ["sleep"]);
  });

  test("invalidate() wakes a sleeping loop without the idle gap", () => {
    const { source, loop, renders, events } = startLoop({ trailingRenders: 0 });
    assert.equal(loop.sleeping, true);

    source.clock.advance(60_000);
    loop.invalidate();

    assert.deepEqual(renders, [0, 0]);
    assert.equal(loop.sleeping, true);
    assert.deepEqual(events, ["sleep", "wake", "sleep"]);
  });

  test("an invalidation during a frame grants one more render", () => {
    let pending = 2;
    const { frames, stepWhileRunning } = startLoop({ trailingRenders: 0 }, (loop) => {
      if (pending-- > 0) {
        loop.invalidate();
      }
    });

    stepWhileRunning(10);

    assert.equal(frames.length, 3);
  });

  test("keepAlive holds frames, then leaves the trailing renders", () => {
    let alive = true;
    const { loop, frames, stepWhileRunning } = startLoop({
      trailingRenders: 1,
      keepAlive: () => alive
    });

    stepWhileRunning(20);
    assert.equal(frames.length, 21);
    alive = false;
    stepWhileRunning(20);

    assert.equal(frames.length, 23);
    assert.equal(loop.sleeping, true);
  });

  test("counts rendered frames, so a maxFps cap keeps stepping", () => {
    let alive = true;
    const { loop, frames, renders, stepWhileRunning } = startLoop({
      trailingRenders: 0,
      maxFps: 10,
      keepAlive: () => alive
    });
    stepWhileRunning(1, 4);
    alive = false;

    stepWhileRunning(100, 4);

    assert.equal(renders.length, 2);
    assert.ok(frames.length > 3);
    assert.equal(loop.sleeping, true);
  });

  test("invalidate() does not wake a stopped loop, asleep or not", () => {
    for (const trailingRenders of [0, 2]) {
      const { source, loop, frames, events } = startLoop({ trailingRenders });
      loop.stop();
      events.length = 0;

      loop.invalidate();

      assert.deepEqual([loop.sleeping, source.running], [false, false]);
      assert.equal(frames.length, 1);
      assert.deepEqual(events, []);
    }
  });

  test("stop() from inside a frame does not emit sleep", () => {
    const { source, events } = startLoop({ trailingRenders: 0 }, (loop) => loop.stop());

    assert.equal(source.running, false);
    assert.deepEqual(events, []);
  });

  test("start() after sleeping owes its renders again", () => {
    const { source, loop, stepWhileRunning } = startLoop({ trailingRenders: 1 });
    stepWhileRunning(1);
    assert.equal(loop.sleeping, true);

    loop.stop().start();

    assert.deepEqual([loop.sleeping, source.running], [false, true]);
  });
});
