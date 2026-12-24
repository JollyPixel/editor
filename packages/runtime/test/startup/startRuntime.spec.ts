// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test,
  type TestContext
} from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry,
  AssetRecord,
  AssetReference,
  AssetType
} from "@jolly-pixel/asset";
import type { Loading } from "@jolly-pixel/ui/elements/loading";

// Import Internal Dependencies
import type { RuntimeCoreOptions } from "../../src/RuntimeCore.ts";
import {
  FRAME_MS,
  MISSED_FRAMES,
  createRuntime,
  mount
} from "../helpers/createRuntime.ts";
import { stubProperty } from "../helpers/stubProperty.ts";

function createLoad(
  t: TestContext,
  options?: RuntimeCoreOptions
) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const container = mount(t, document.createElement("div"));
  const fixture = createRuntime(t, options);

  return {
    ...fixture,
    container,
    get screen(): Loading {
      const screen = container.querySelector("jolly-loading");
      assert.ok(screen);

      return screen;
    },
    async advance(milliseconds: number): Promise<void> {
      for (let round = 0; round < 10; round++) {
        await setImmediate();
        t.mock.timers.tick(round === 5 ? milliseconds : 0);
        if (fixture.source.running) {
          fixture.source.step(FRAME_MS);
        }
      }
    }
  };
}

describe("startRuntime", () => {
  test("traces each step and starts once the scene has loaded", async(t) => {
    const steps: unknown[] = [];
    const { runtime, backend, source, canvas, container } = createLoad(t, {
      logger: {
        warn: () => undefined,
        async step(
          name,
          run,
          meta
        ) {
          steps.push(meta ? [name, meta] : name);
          const result = await run();
          steps.push(`${name} done`);

          return result;
        }
      }
    });
    const scene = Promise.withResolvers<void>();
    backend.loadScene = (name) => {
      steps.push(name);

      return scene.promise;
    };

    const loading = runtime.load({
      skipLoadingScreen: true,
      loadingContainer: container,
      scene: "level"
    });
    await setImmediate();
    assert.deepEqual(steps, ["assets", "assets done", "scene", "level"]);
    assert.equal(runtime.running, false);

    steps.length = 0;
    scene.resolve();
    await loading;
    assert.equal(runtime.running, true);
    assert.deepEqual(steps, ["scene done", ["first frame", { visibility: "visible" }]]);
    source.step(FRAME_MS);
    await setImmediate();
    assert.equal(steps.at(-1), "first frame done");
    assert.equal(container.childElementCount, 0);
    assert.equal(canvas.style.opacity, "1");
  });

  for (const skipLoadingScreen of [true, false]) {
    test(`rethrows a failed load, stopped, with skipLoadingScreen: ${skipLoadingScreen}`, async(t) => {
      const { runtime, backend, container } = createLoad(t);
      const cause = new Error("decoder failed");
      const failure = new Error("missing asset", { cause });
      backend.loadScene = () => Promise.reject(failure);

      await assert.rejects(runtime.load({
        skipLoadingScreen,
        loadingContainer: container,
        scene: "failing"
      }), failure);

      assert.equal(runtime.running, false);
      const screen = container.querySelector("jolly-loading");
      assert.deepEqual(
        screen && [screen.errorMessage, screen.errorStack],
        skipLoadingScreen ? null : ["missing asset", cause.stack]
      );
    });
  }

  test("stops the runtime when its shaders fail to compile", async(t) => {
    const { runtime, backend, container, advance } = createLoad(t);
    const failure = new Error("device lost");
    backend.pendingCompiles = 1;
    backend.compiled = () => Promise.reject(failure);

    const rejected = assert.rejects(
      runtime.load({ loadingContainer: container, loadingDelay: 0 }),
      failure
    );
    await advance(0);
    await rejected;
    assert.equal(runtime.running, false);
  });

  test("shows asset and scene progress on the screen already in the container", async(t) => {
    const fixture = createLoad(t);
    const { runtime, backend, world, container, canvas } = fixture;
    const screen = document.createElement("jolly-loading");
    container.append(screen);
    const texture = new AssetType<string>("texture");
    const asset = Promise.withResolvers<string>();
    world.assetCoordinator = new AssetCoordinator({
      catalog: new AssetCatalog([
        new AssetRecord({ id: "atlas", kind: "texture", path: "http://localhost/f00d/World%20Atlas.png" })
      ]),
      loaders: new AssetLoaderRegistry().register(texture, { load: () => asset.promise })
    });
    backend.loadScene = (_scene, onProgress) => {
      onProgress({
        completed: 3,
        total: 7,
        currentAsset: new AssetRecord({ id: "sale", kind: "texture", path: "textures/100%.png" })
      });

      return Promise.withResolvers<void>().promise;
    };

    void runtime.load({
      loadingContainer: container,
      assets: [new AssetReference("atlas", texture)],
      scene: "level"
    });
    assert.equal(fixture.screen, screen);
    assert.equal(container.childElementCount, 1);
    assert.deepEqual([canvas.style.opacity, canvas.style.transition], ["0", "opacity 0.5s ease-in"]);
    await setImmediate();
    assert.deepEqual([screen.progress, screen.maxProgress], [0, 1]);

    const names: string[] = [];
    t.mock.method(screen, "showAsset", (name: string) => names.push(name));
    asset.resolve("pixels");
    await setImmediate();
    assert.deepEqual([...new Set(names)], ["World Atlas.png", "100%.png"]);
    assert.deepEqual([screen.progress, screen.maxProgress], [3, 7]);
  });

  test("shows the canvas once its shaders compiled, ignoring the frames missed meanwhile", async(t) => {
    const fixture = createLoad(t);
    const { runtime, backend, source, canvas, container, advance } = fixture;
    const compiled = Promise.withResolvers<void>();
    backend.pendingCompiles = 1;
    backend.compiled = () => compiled.promise;

    const loading = runtime.load({ loadingContainer: container, loadingDelay: 0 });
    await advance(0);
    const { screen } = fixture;
    assert.equal(runtime.running, true);
    assert.equal(screen.assetName, "Compiling shaders...");
    source.run(MISSED_FRAMES);
    await advance(2_000);
    assert.equal(canvas.style.opacity, "0");

    backend.pendingCompiles = 0;
    compiled.resolve();
    await advance(400);
    await advance(500);
    await loading;
    assert.equal(canvas.style.opacity, "1");
    assert.equal(screen.isConnected, false);
    assert.equal(screen.progressPercentage, 100);
    assert.equal(runtime.loop.scheduler.maxFps, Infinity);
  });

  test("stops waiting for shaders after 3 s", async(t) => {
    const fixture = createLoad(t);
    const { runtime, backend, container, advance } = fixture;
    backend.pendingCompiles = 1;
    backend.compiled = () => Promise.withResolvers<void>().promise;

    void runtime.load({ loadingContainer: container, loadingDelay: 0 });
    await advance(0);
    const { screen } = fixture;
    await advance(2_999);
    assert.equal(screen.progress, 0);
    await advance(1);
    assert.equal(screen.progress, 1);
  });

  test("keeps the screen for 850 ms by default while the scene loads", async(t) => {
    const { runtime, backend, advance } = createLoad(t);
    let scenes = 0;
    backend.loadScene = async() => void scenes++;

    const loading = runtime.load({ scene: "level" });
    const screen = document.querySelector("body > jolly-loading");
    assert.ok(screen);
    t.after(() => screen.remove());
    await advance(849);
    await advance(0);
    assert.equal(scenes, 1);
    assert.equal(Reflect.get(screen, "progress"), 0);

    await advance(1);
    await advance(400);
    await advance(500);
    await loading;
    assert.equal(screen.isConnected, false);
  });

  test("never waits for shaders on a hidden page", async(t) => {
    stubProperty(t, document, "visibilityState", "hidden");
    const { runtime, backend, container, canvas, advance } = createLoad(t);
    backend.pendingCompiles = 1;
    backend.compiled = () => Promise.withResolvers<void>().promise;

    const loading = runtime.load({ loadingContainer: container, loadingDelay: 0 });
    await advance(0);
    await advance(400);
    await advance(500);
    await loading;
    assert.equal(canvas.style.opacity, "1");
  });
});
