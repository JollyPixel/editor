// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import { FrameRate } from "../src/loop/FrameRate.ts";
import type {
  RuntimeLogger,
  RuntimeLogMeta
} from "../src/contract/RuntimeLogger.ts";
import {
  FRAME_MS,
  createRuntime
} from "./helpers/createRuntime.ts";
import {
  advanceTimers,
  runAllTimers
} from "./helpers/mockTimers.ts";

describe("RuntimeCore", () => {
  test("load starts the runtime once the scene has loaded", async() => {
    const requested = Promise.withResolvers<void>();
    const scene = Promise.withResolvers<void>();
    const { runtime, dispose } = createRuntime({
      loadScene: () => {
        requested.resolve();

        return scene.promise;
      }
    });

    const loading = runtime.load({
      skipLoadingScreen: true,
      scene: "level"
    });
    await requested.promise;
    assert.equal(runtime.running, false);

    scene.resolve();
    await loading;

    assert.equal(runtime.running, true);
    dispose();
  });

  test("load traces the first frame with the page visibility", async() => {
    const steps: Array<[string, RuntimeLogMeta | undefined]> = [];
    const finished: string[] = [];
    const logger: RuntimeLogger = {
      warn: () => undefined,
      async step(
        name,
        run,
        meta
      ) {
        steps.push([name, meta]);
        const result = await run();
        finished.push(name);

        return result;
      }
    };
    const { runtime, source, dispose } = createRuntime({ logger });

    await runtime.load({
      skipLoadingScreen: true
    });

    assert.deepEqual(steps.at(-1), [
      "first frame",
      { visibility: document.visibilityState }
    ]);
    assert.equal(finished.includes("first frame"), false);

    source.step(16);
    await setImmediate();

    assert.equal(finished.includes("first frame"), true);
    dispose();
  });

  test("bootCapture starts a capture counting from page load", () => {
    const { runtime, dispose } = createRuntime({ bootCapture: true });

    assert.equal(runtime.captures.recording, true);
    assert.ok(runtime.captures.elapsed >= 0);
    assert.ok(runtime.stats.definitions.some((metric) => metric.id === "frameGap"));
    dispose();
    assert.equal(runtime.captures.recording, false);
  });

  test("dispose releases the world it assigned to globalThis.game", () => {
    const { runtime, dispose } = createRuntime();
    assert.strictEqual(Reflect.get(globalThis, "game"), runtime.world);

    dispose();

    assert.equal(Reflect.has(globalThis, "game"), false);
  });

  test("the adaptive frame rate halves the render rate while frames keep missing", async() => {
    const { runtime, source, dispose } = createRuntime();
    const changes: number[] = [];
    runtime.governor?.on("change", ({ maxFps }) => changes.push(Math.round(maxFps)));
    await runtime.load({ skipLoadingScreen: true });
    assert.equal(runtime.loop.scheduler.maxFps, Infinity);

    source.run(frames(2300, 3));

    assert.equal(Math.round(runtime.loop.scheduler.maxFps), 30);
    assert.deepEqual(changes, [30]);
    dispose();
  });

  test("a capped frame rate keeps its cap while frames keep missing", async() => {
    const { runtime, source, dispose } = createRuntime({
      frameRate: FrameRate.capped(60)
    });
    assert.equal(runtime.loop.scheduler.maxFps, 60);
    await runtime.load({ skipLoadingScreen: true });

    source.run(frames(2300, 3));

    assert.equal(runtime.loop.scheduler.maxFps, 60);
    assert.equal(runtime.governor, null);
    dispose();
  });

  test("the display frame rate renders uncapped while frames keep missing", async() => {
    const { runtime, source, dispose } = createRuntime({
      frameRate: FrameRate.display()
    });
    await runtime.load({ skipLoadingScreen: true });

    source.run(frames(2300, 3));

    assert.equal(runtime.loop.scheduler.maxFps, Infinity);
    assert.equal(runtime.governor, null);
    dispose();
  });

  test("the adaptive frame rate ignores missed frames when started without load", () => {
    const { runtime, source, dispose } = createRuntime();
    runtime.start();

    source.run(frames(2300, 3));

    assert.equal(runtime.loop.scheduler.maxFps, Infinity);
    dispose();
  });

  test("the cadence reports an overload from the GPU time once loaded", async() => {
    const { runtime, source, dispose } = createRuntime({
      frameRate: FrameRate.display(),
      gpuTime: () => 20
    });
    await runtime.load({ skipLoadingScreen: true });

    source.run(frames(5000, Infinity));

    assert.equal(runtime.cadence.state, "overloaded");
    dispose();
  });

  test("the cadence ignores frames when started without load", () => {
    const { runtime, source, dispose } = createRuntime({
      gpuTime: () => 20
    });
    runtime.start();

    source.run(frames(5000, Infinity));

    assert.equal(runtime.cadence.state, "display");
    dispose();
  });

  test("load keeps the full render rate after frames missed behind the loading screen", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const { runtime, source, dispose } = createRuntime();

    const loading = runtime.load({
      loadingContainer: container,
      loadingDelay: 0
    });
    await advanceTimers(t, 0);
    source.run(frames(2300, 3));

    await runAllTimers(t);
    await loading;

    assert.equal(runtime.loop.scheduler.maxFps, Infinity);
    dispose();
    container.remove();
  });
});

function frames(
  durationMs: number,
  missEvery: number
): number[] {
  const deltas: number[] = [];
  let elapsed = 0;
  while (elapsed < durationMs) {
    const missed = (deltas.length + 1) % missEvery === 0;
    const delta = (missed ? 2 : 1) * FRAME_MS;
    deltas.push(delta);
    elapsed += delta;
  }

  return deltas;
}
