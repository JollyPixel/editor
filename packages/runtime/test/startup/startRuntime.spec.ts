// Import Node.js Dependencies
import {
  describe,
  mock,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  startRuntime,
  type RuntimeStartupBackend,
  type RuntimeStartupHost
} from "../../src/startup/startRuntime.ts";
import {
  SilentLogger,
  type RuntimeLogger
} from "../../src/contract/RuntimeLogger.ts";
import { stubProperty } from "../helpers/stubProperty.ts";
import {
  advanceTimers,
  runAllTimers
} from "../helpers/mockTimers.ts";

function createFakeRuntime() {
  const compiled = Promise.withResolvers<void>();
  const start = mock.fn(() => undefined);
  const compiledFrame = mock.fn(() => compiled.promise);
  const runtime: RuntimeStartupHost = {
    canvas: document.createElement("canvas"),
    world: {
      assetCoordinator: new AssetCoordinator({
        catalog: new AssetCatalog([]),
        loaders: new AssetLoaderRegistry()
      })
    },
    start,
    stop: () => undefined,
    nextFrame: () => Promise.withResolvers<void>().promise,
    compiledFrame
  };
  const adaptPixelRatio = mock.fn((_ratio: number) => void 0);
  const loadScene = mock.fn((_scene: string) => Promise.resolve());
  const backend: RuntimeStartupBackend<string> = {
    adaptPixelRatio,
    loadScene
  };

  return {
    runtime,
    backend,
    loadScene,
    adaptPixelRatio,
    start,
    compiledFrame,
    compiled
  };
}

function createRecordingLogger() {
  const steps: string[] = [];
  const logger: RuntimeLogger = {
    warn: () => undefined,
    step(name, run) {
      steps.push(name);

      return run();
    }
  };

  return { logger, steps };
}

describe("startRuntime (skipLoadingScreen)", () => {
  test("never mounts the loading screen and never waits for shader compiles", async() => {
    const container = document.createElement("div");
    const { runtime, backend, compiledFrame } = createFakeRuntime();

    await startRuntime(runtime, backend, new SilentLogger(), {
      skipLoadingScreen: true,
      loadingContainer: container
    });

    assert.strictEqual(container.childElementCount, 0);
    assert.strictEqual(runtime.canvas.style.opacity, "1");
    assert.strictEqual(compiledFrame.mock.callCount(), 0);
  });

  test("resolves only once the initial scene has loaded", async() => {
    const { runtime, backend, loadScene } = createFakeRuntime();
    const requested = Promise.withResolvers<string>();
    const scene = Promise.withResolvers<void>();
    loadScene.mock.mockImplementation((name) => {
      requested.resolve(name);

      return scene.promise;
    });
    let started = false;

    const startup = startRuntime(runtime, backend, new SilentLogger(), {
      skipLoadingScreen: true,
      scene: "level"
    }).then(() => {
      started = true;
    });

    assert.strictEqual(await requested.promise, "level");
    assert.strictEqual(started, false);

    scene.resolve();
    await startup;

    assert.strictEqual(started, true);
  });

  test("rethrows a failed scene load without building a loading screen error panel", async() => {
    const container = document.createElement("div");
    const { runtime, backend, loadScene } = createFakeRuntime();
    const failure = new Error("missing asset");
    loadScene.mock.mockImplementation(() => Promise.reject(failure));

    await assert.rejects(
      () => startRuntime(runtime, backend, new SilentLogger(), {
        skipLoadingScreen: true,
        loadingContainer: container,
        scene: "failing"
      }),
      failure
    );

    assert.strictEqual(container.childElementCount, 0);
  });
});

describe("startRuntime (pixel ratio)", () => {
  test("hands the device pixel ratio to the backend", async() => {
    const { runtime, backend, adaptPixelRatio } = createFakeRuntime();

    await startRuntime(runtime, backend, new SilentLogger(), {
      skipLoadingScreen: true
    });

    assert.strictEqual(adaptPixelRatio.mock.callCount(), 1);
  });
});

describe("startRuntime (tracing)", () => {
  test("traces the assets, scene and first frame steps", async() => {
    const { runtime, backend } = createFakeRuntime();
    const { logger, steps } = createRecordingLogger();

    await startRuntime(
      runtime,
      backend,
      logger,
      {
        skipLoadingScreen: true,
        scene: "empty"
      }
    );

    assert.deepStrictEqual(steps, ["assets", "scene", "first frame"]);
  });
});

describe("startRuntime (loading screen)", () => {
  test("loads the scene while the minimum loading delay runs", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { runtime, backend, loadScene } = createFakeRuntime();
    loadScene.mock.mockImplementation(() => Promise.withResolvers<void>().promise);

    void startRuntime(runtime, backend, new SilentLogger(), {
      loadingContainer: mountContainer(t),
      loadingDelay: 10_000,
      scene: "level"
    });
    await advanceTimers(t, 0);

    assert.strictEqual(loadScene.mock.callCount(), 1);
  });

  test("starts the runtime behind the screen and shows the canvas once its shaders compiled", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { runtime, backend, start, compiled } = createFakeRuntime();
    const { logger, steps } = createRecordingLogger();
    let started = false;

    const startup = startRuntime(runtime, backend, logger, {
      loadingContainer: mountContainer(t),
      loadingDelay: 0
    }).then(() => {
      started = true;
    });
    await advanceTimers(t, 0);

    assert.strictEqual(start.mock.callCount(), 1);
    assert.strictEqual(steps.at(-1), "compile");
    assert.strictEqual(runtime.canvas.style.opacity, "0");

    compiled.resolve();
    await runAllTimers(t);
    await startup;

    assert.strictEqual(started, true);
    assert.strictEqual(runtime.canvas.style.opacity, "1");
  });

  test("shows the canvas after 3 s when its shaders never finish compiling", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { runtime, backend } = createFakeRuntime();

    const startup = startRuntime(runtime, backend, new SilentLogger(), {
      loadingContainer: mountContainer(t),
      loadingDelay: 0
    });
    await advanceTimers(t, 2_999);
    assert.strictEqual(runtime.canvas.style.opacity, "0");

    await runAllTimers(t);
    await startup;

    assert.strictEqual(runtime.canvas.style.opacity, "1");
  });
});

describe("startRuntime (hidden page)", () => {
  stubProperty(document, "visibilityState", "hidden");

  test("shows the canvas without waiting for shader compiles", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { runtime, backend, start, compiledFrame } = createFakeRuntime();

    const startup = startRuntime(runtime, backend, new SilentLogger(), {
      loadingContainer: mountContainer(t),
      loadingDelay: 0
    });
    await runAllTimers(t);
    await startup;

    assert.strictEqual(start.mock.callCount(), 1);
    assert.strictEqual(compiledFrame.mock.callCount(), 0);
    assert.strictEqual(runtime.canvas.style.opacity, "1");
  });
});

function mountContainer(
  t: TestContext
): HTMLElement {
  const container = document.createElement("div");
  document.body.appendChild(container);
  t.after(() => container.remove());

  return container;
}
