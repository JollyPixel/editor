// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  FRAME_MS,
  FakeCompiles,
  createRuntime
} from "./helpers/createRuntime.ts";

describe("RuntimeCore frame stepping", () => {
  test("nextFrame resolves after the next update", async() => {
    const { runtime, source, dispose } = createRuntime();
    runtime.start();
    const frame = track(runtime.nextFrame());

    await setImmediate();
    assert.equal(frame.settled, false);

    source.step(FRAME_MS);
    await setImmediate();
    assert.equal(frame.settled, true);
    dispose();
  });

  test("frames(n) resolves after n updates, requesting each one", async() => {
    const { runtime, source, dispose } = createRuntime();
    let invalidations = 0;
    runtime.world.on("invalidate", () => invalidations++);
    runtime.start();
    const stepped = track(runtime.frames(3));

    source.step(FRAME_MS);
    await setImmediate();
    source.step(FRAME_MS);
    await setImmediate();
    assert.equal(stepped.settled, false);

    source.step(FRAME_MS);
    await setImmediate();
    assert.equal(stepped.settled, true);
    assert.equal(invalidations, 3);
    dispose();
  });

  test("frames(0) resolves while stopped", async() => {
    const { runtime, dispose } = createRuntime();

    await runtime.frames(0);
    dispose();
  });

  test("compiledFrame waits for the pipelines of the frame after awake, then draws once more", async() => {
    const compiles = new FakeCompiles();
    const { runtime, source, dispose } = createRuntime({ compiles });
    runtime.start();
    const frame = track(runtime.compiledFrame());

    source.step(FRAME_MS);
    compiles.begin();
    source.step(FRAME_MS);
    await setImmediate();
    assert.equal(frame.settled, false);

    compiles.finish();
    await setImmediate();
    assert.equal(frame.settled, false);

    source.step(FRAME_MS);
    await setImmediate();
    assert.equal(frame.settled, true);
    dispose();
  });
});

function track(
  promise: Promise<void>
): { settled: boolean; } {
  const state = { settled: false };
  void promise.then(() => {
    state.settled = true;
  });

  return state;
}
