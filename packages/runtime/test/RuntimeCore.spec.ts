// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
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
      maxFps: 60,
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
      skipLoadingScreen: true,
      maxFps: 60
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

  test("dispose releases the world it assigned to globalThis.game", () => {
    const { runtime, dispose } = createRuntime();
    assert.strictEqual(Reflect.get(globalThis, "game"), runtime.world);

    dispose();

    assert.equal(Reflect.has(globalThis, "game"), false);
  });

  test("load without maxFps halves the render rate while frames keep missing", async() => {
    const { runtime, source, dispose } = createRuntime();
    await runtime.load({ skipLoadingScreen: true });
    assert.equal(runtime.loop.scheduler.maxFps, Infinity);

    source.run(frames(2300, 3));

    assert.equal(Math.round(runtime.loop.scheduler.maxFps), 30);
    dispose();
  });

  test("load with maxFps keeps that cap while frames keep missing", async() => {
    const { runtime, source, dispose } = createRuntime();
    await runtime.load({
      skipLoadingScreen: true,
      maxFps: 60
    });

    source.run(frames(2300, 3));

    assert.equal(runtime.loop.scheduler.maxFps, 60);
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
