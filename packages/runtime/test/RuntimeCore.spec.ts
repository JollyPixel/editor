// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import { FrameRate } from "../src/loop/FrameRate.ts";
import {
  FRAME_MS,
  MISSED_FRAMES,
  createRuntime
} from "./helpers/createRuntime.ts";

function track(
  promise: Promise<void>
): { settled: boolean; } {
  const state = { settled: false };
  void promise.then(() => {
    state.settled = true;
  });

  return state;
}

describe("RuntimeCore", () => {
  test("start and stop are idempotent, dispose stops first", (t) => {
    const { runtime, backend, source } = createRuntime(t);
    assert.equal(runtime.running, false);

    runtime.start();
    runtime.start();
    assert.equal(runtime.running, true);
    assert.equal(source.running, true);
    runtime.stop();
    runtime.stop();
    assert.equal(runtime.running, false);
    assert.equal(source.running, false);
    runtime.start();
    runtime.dispose();

    assert.deepEqual(backend.calls, ["start", "stop", "start", "stop", "dispose"]);
    assert.equal(runtime.overlay.element.isConnected, false);
  });

  test("stops when the world asks to exit", (t) => {
    const { runtime, world, source } = createRuntime(t);
    runtime.start();
    world.exit = true;
    source.step(FRAME_MS);

    assert.equal(runtime.running, false);
  });

  test("dispose releases globalThis.game unless another runtime took it", (t) => {
    const { runtime: first } = createRuntime(t);
    assert.equal(Reflect.get(globalThis, "game"), first.world);
    const { runtime: second } = createRuntime(t);

    first.dispose();
    assert.equal(Reflect.get(globalThis, "game"), second.world);
    second.dispose();
    assert.equal(Reflect.has(globalThis, "game"), false);
  });

  test("renderOnDemand sleeps after 2 s unless the world animates or receives input", (t) => {
    const { runtime, world, source } = createRuntime(t, { renderOnDemand: true });
    runtime.start();
    world.animating = true;
    source.run([1000, 1000, 1000]);
    world.animating = false;
    world.input.wasActive = true;
    source.run([1000, 1000, 1000]);
    world.input.wasActive = false;
    source.run([16, 16, 16, 1900]);
    assert.equal(runtime.loop.sleeping, false);

    source.step(100);
    assert.equal(runtime.loop.sleeping, true);
    world.invalidate();
    assert.equal(runtime.loop.sleeping, false);
  });

  test("gives its loop to the world of any backend", (t) => {
    const { runtime, world } = createRuntime(t);

    assert.strictEqual(world.loop, runtime.loop);
  });

  test("renders continuously by default", (t) => {
    const { runtime, source } = createRuntime(t);
    runtime.start();
    source.run([1000, 1000, 1000, 1000]);

    assert.equal(runtime.renderOnDemand, false);
    assert.equal(runtime.loop.sleeping, false);
  });

  test("leaves the time spent stopped or asleep out of the frame rate", (t) => {
    let now = 0;
    t.mock.method(performance, "now", () => now);
    const { runtime, source } = createRuntime(t, {
      renderOnDemand: true,
      loop: { idleDelay: 0 }
    });
    for (const resume of [() => runtime.start(), () => runtime.world.invalidate()]) {
      now += 10_000;
      resume();
      for (let frame = 0; frame < 2; frame++) {
        now += 20;
        source.step(20);
      }
      assert.equal(runtime.loop.sleeping, true);
    }

    assert.deepEqual(runtime.stats.history("fps"), [50]);
  });

  for (const [mode, frameRate, maxFps, degradedFps] of [
    ["adaptive", undefined, Infinity, 30],
    ["capped", FrameRate.capped(60), 60, 60],
    ["display", FrameRate.display(), Infinity, Infinity]
  ] as const) {
    test(`the ${mode} frame rate renders at ${degradedFps} fps while frames keep missing`, async(t) => {
      const { runtime, source } = createRuntime(t, { frameRate });
      await runtime.load({ skipLoadingScreen: true });
      assert.equal(runtime.loop.scheduler.maxFps, maxFps);

      source.run(MISSED_FRAMES);

      assert.equal(Math.round(runtime.loop.scheduler.maxFps), degradedFps);
      assert.equal(runtime.governor === null, mode !== "adaptive");
    });
  }

  test("FrameRate keeps its mode and rejects a cap that is not a finite number above 0", () => {
    const capped = FrameRate.capped(90);
    assert.deepEqual({ ...capped }, { mode: "capped", maxFps: 90 });
    assert.ok(Object.isFrozen(capped));
    assert.deepEqual({ ...FrameRate.adaptive() }, { mode: "adaptive", maxFps: Infinity });
    assert.deepEqual({ ...FrameRate.display() }, { mode: "display", maxFps: Infinity });

    for (const maxFps of [0, -30, Infinity, NaN]) {
      assert.throws(() => FrameRate.capped(maxFps), RangeError, String(maxFps));
    }
  });

  for (const [cost, cpuTime, gpuTime, state] of [
    ["cheap frames", 1, null, "display"],
    ["a long GPU time", 1, 20, "overloaded"],
    ["a long CPU time", 20, 1, "overloaded"]
  ] as const) {
    test(`the cadence reads ${state} from ${cost}`, async(t) => {
      let now = 0;
      t.mock.method(performance, "now", () => now);
      const { runtime, backend, source } = createRuntime(t, { frameRate: FrameRate.display() });
      t.mock.method(backend.world, "tick", () => {
        now += cpuTime;

        return false;
      });
      backend.gpuTime = gpuTime;
      await runtime.load({ skipLoadingScreen: true });
      source.run(Array.from({ length: 300 }, () => FRAME_MS));

      assert.equal(runtime.cadence.state, state);
    });
  }

  test("the governor and the cadence ignore frames when started without load", (t) => {
    const { runtime, backend, source } = createRuntime(t);
    backend.gpuTime = 20;
    runtime.start();
    source.run([...MISSED_FRAMES, ...MISSED_FRAMES]);

    assert.equal(runtime.loop.scheduler.maxFps, Infinity);
    assert.equal(runtime.cadence.state, "display");
  });

  test("frames(n) resolves after n updates, requesting each one", async(t) => {
    const { runtime, world, source } = createRuntime(t);
    await runtime.frames(0);
    let invalidations = 0;
    world.on("invalidate", () => invalidations++);
    runtime.start();
    const stepped = track(runtime.frames(2));

    await setImmediate();
    source.step(FRAME_MS);
    await setImmediate();
    assert.equal(stepped.settled, false);

    source.step(FRAME_MS);
    await setImmediate();
    assert.equal(stepped.settled, true);
    assert.equal(invalidations, 2);
  });

  test("compiledFrame waits for the pipelines of the frame after awake, then draws once more", async(t) => {
    const { runtime, backend, source } = createRuntime(t);
    const compiled = Promise.withResolvers<void>();
    backend.compiled = () => compiled.promise;
    runtime.start();
    const frame = track(runtime.compiledFrame());

    source.step(FRAME_MS);
    await setImmediate();
    backend.pendingCompiles = 1;
    source.step(FRAME_MS);
    await setImmediate();
    assert.equal(frame.settled, false);

    backend.pendingCompiles = 0;
    compiled.resolve();
    await setImmediate();
    assert.equal(frame.settled, false);

    source.step(FRAME_MS);
    await setImmediate();
    assert.equal(frame.settled, true);
  });
});
