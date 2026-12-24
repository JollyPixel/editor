// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  GameLoop,
  ManualFrameSource,
  type FrameSchedule,
  type GameLoopCallbacks,
  type GameLoopOptions
} from "../src/index.ts";
import { scenarios } from "../fixtures/scenarios.ts";
import { replay } from "./helpers/tapes.ts";

function record() {
  const frames: FrameSchedule[] = [];
  const calls: unknown[][] = [];
  const callbacks: GameLoopCallbacks = {
    frame: (schedule, now) => {
      frames.push(schedule);
      calls.push(["frame", schedule, now]);
    },
    fixedUpdate: (...args) => calls.push(["fixedUpdate", ...args]),
    update: (...args) => calls.push(["update", ...args])
  };

  return { frames, calls, callbacks };
}

function harness(
  options: GameLoopOptions = {}
) {
  const source = new ManualFrameSource();
  const loop = new GameLoop({ source, ...options });
  const events: unknown[][] = [];
  for (const name of ["start", "stop", "pause", "panic", "clamp"] as const) {
    loop.on(name, (...payload: unknown[]) => events.push([name, ...payload]));
  }

  return { source, loop, events, ...record() };
}

describe("Loop.GameLoop", () => {
  test("runs frame, then each fixed step, then update on rendered frames", () => {
    for (const { name, options, deltas } of Object.values(scenarios)) {
      const { source, loop, calls, callbacks } = harness(options);
      let now = 0;
      const expected = replay(deltas, options).schedules.flatMap((schedule, index) => {
        now += deltas[index];
        const { steps, fixedDelta, render, renderDelta, alpha } = schedule;

        return [
          ["frame", schedule, now],
          ...Array.from({ length: steps }, (_, step) => ["fixedUpdate", fixedDelta, step]),
          ...(render ? [["update", renderDelta, alpha]] : [])
        ];
      });

      loop.start(callbacks);
      calls.length = 0;
      source.run(deltas);

      assert.deepEqual(calls, expected, name);
    }
  });

  test("keeps its callbacks over a stop/start cycle unless replaced", () => {
    const { source, loop, frames, callbacks } = harness();
    const replacement = record();

    loop.start(callbacks).stop().start();
    source.step(16);
    assert.equal(frames.length, 3);

    loop.stop().start(replacement.callbacks);
    source.step(16);
    assert.equal(frames.length, 3);
    assert.equal(replacement.frames.length, 2);
  });

  describe("lifecycle", () => {
    test("start() and stop() drive the source and emit once", () => {
      const { source, loop, events } = harness();
      assert.equal(loop.source, source);
      assert.equal(loop.running, false);

      loop.start();
      assert.throws(() => loop.start(), /already running/);
      assert.deepEqual([loop.running, source.running], [true, true]);

      loop.stop().stop();
      assert.deepEqual([loop.running, source.running], [false, false]);
      assert.deepEqual(events, [["start"], ["stop"]]);
    });

    test("start() resets the scheduler", () => {
      const { source, loop } = harness();
      loop.start();
      source.step(200);
      assert.ok(loop.scheduler.time > 0);

      loop.stop().start();

      const { time, elapsed, frameCount } = loop.scheduler;
      assert.deepEqual([time, elapsed, frameCount], [0, 0, 1]);
    });

    test("stop() clears the paused state", () => {
      const { loop } = harness();

      loop.start().pause().stop();

      assert.equal(loop.paused, false);
      assert.equal(loop.scheduler.timeScale, 1);
    });
  });

  describe("pause", () => {
    test("renders without simulating, and never replays the paused time", () => {
      const { source, loop, frames, events, callbacks } = harness();
      loop.start(callbacks);
      source.step(16);
      events.length = 0;

      loop.pause().pause();
      source.run([16, 5000, 5000]);
      assert.equal(loop.paused, true);
      assert.ok(frames.slice(2).every(({ steps, render }) => steps === 0 && render));

      loop.resume().resume();
      source.step(16);
      assert.equal(loop.paused, false);
      assert.equal(frames.at(-1)?.steps, 1);
      assert.equal(loop.scheduler.elapsed, 32);
      assert.equal(loop.scheduler.droppedTime, 0);
      assert.deepEqual(
        events.filter(([name]) => name === "pause"),
        [["pause", { paused: true }], ["pause", { paused: false }]]
      );
    });

    test("timeScale set while paused applies on resume", () => {
      const { loop } = harness();
      loop.start().pause();

      loop.timeScale = 0.5;
      assert.deepEqual([loop.timeScale, loop.scheduler.timeScale], [0.5, 0]);

      loop.resume();
      assert.equal(loop.scheduler.timeScale, 0.5);
    });
  });

  test("a rejected timeScale leaves the current one untouched", () => {
    const { loop } = harness();
    loop.timeScale = 2;

    assert.throws(() => {
      loop.timeScale = -1;
    }, RangeError);

    assert.deepEqual([loop.timeScale, loop.scheduler.timeScale], [2, 2]);
  });

  describe("step()", () => {
    test("runs the requested steps on the next frame only, one by default, while paused", () => {
      const { source, loop, frames, callbacks } = harness({ maxFps: 30 });
      loop.start(callbacks).pause();

      loop.step(2);
      source.run([4, 4]);
      loop.step();
      source.run([4, 4]);

      assert.deepEqual(frames.map(({ steps }) => steps), [0, 2, 0, 1, 0]);
      assert.deepEqual(
        frames.map(({ render }) => render),
        [true, true, false, true, false]
      );
      assert.equal(loop.paused, true);
    });

    test("wakes a sleeping loop", () => {
      const { loop, frames, callbacks } = harness({
        keepAlive: () => false,
        trailingRenders: 0
      });
      loop.start(callbacks).pause();
      assert.equal(loop.sleeping, true);

      loop.step();

      assert.equal(frames.at(-1)?.steps, 1);
      assert.equal(loop.sleeping, true);
    });

    test("does nothing while stopped", () => {
      const { source, loop, frames, callbacks } = harness({ timeScale: 0 });
      loop.start(callbacks).stop();

      loop.step(3);
      assert.equal(source.running, false);
      loop.scheduler.advance(0);

      assert.equal(loop.scheduler.time, 0);
      assert.equal(frames.length, 1);
    });
  });

  test("emits panic with the dropped time and clamp with both deltas, independently", () => {
    const { source, loop, events } = harness();
    loop.start();
    events.length = 0;

    source.step(200);
    const { droppedTime } = loop.scheduler;
    loop.scheduler.maxStepsPerFrame = 100;
    source.step(5000);

    assert.ok(droppedTime > 100);
    assert.deepEqual(events, [
      ["panic", { droppedMs: droppedTime, steps: 5 }],
      ["clamp", { rawDelta: 5000, frameDelta: 250 }]
    ]);
  });
});
