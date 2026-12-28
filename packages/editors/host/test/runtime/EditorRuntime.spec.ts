// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
import { Preferences } from "@jolly-pixel/preferences";
import type { ProfilerOptions } from "@jolly-pixel/runtime";
import {
  FrameRate,
  Runtime,
  type RuntimeOptions
} from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import {
  EditorRuntime,
  type EditorRuntimeCreateOptions
} from "#src/runtime/EditorRuntime.ts";
import { HOST_PARAMS } from "#src/launch/HostParams.ts";
import { captureLogs } from "../helpers/logs.ts";
import { createProfilerPage } from "../helpers/runtime/profilerPage.ts";

function fakeRuntime(
  members: object = {}
): Runtime {
  return {
    loop: {
      scheduler: {
        maxFps: Infinity
      }
    },
    world: {
      input: {
        keyboard: {
          addGuard: () => undefined
        }
      }
    },
    ...members
  } as unknown as Runtime;
}

function setup(
  t: TestContext
) {
  const created = t.mock.method(
    Runtime,
    "create",
    (_canvas: unknown, _options?: RuntimeOptions) => Promise.resolve(fakeRuntime())
  );

  return async(
    search: string,
    options: EditorRuntimeCreateOptions = {}
  ) => {
    const { samples } = await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read(search),
      ...options
    });

    return {
      samples,
      options: created.mock.calls.at(-1)?.arguments[1]
    };
  };
}

describe("EditorRuntime", () => {
  test("renders on demand only inside a shell or when the render param asks for it", async(t) => {
    const create = setup(t);
    for (const [search, options, expected] of [
      ["", { inShell: true }, true],
      ["?render=continuous", { inShell: true }, false],
      ["", { inShell: true, renderOnDemand: false }, false],
      ["", { inShell: false }, false],
      ["?render=on-demand", { inShell: false }, true]
    ] as const) {
      const created = await create(search, options);
      assert.equal(created.options?.renderOnDemand, expected, `${search} ${JSON.stringify(options)}`);
    }
  });

  test("the gpu-time param measures GPU time and keeps the editor renderer options", async(t) => {
    const create = setup(t);
    for (const [search, expected] of [
      ["?gpu-time", { webgpu: { antialias: false }, gpuTime: true }],
      ["", { webgpu: { antialias: false } }]
    ] as const) {
      const { options } = await create(search, {
        renderer: {
          webgpu: {
            antialias: false
          }
        }
      });
      assert.deepEqual(options?.renderer, expected);
    }
  });

  test("renders at the display rate, the frameRate option, or the max-fps param over both", async(t) => {
    const create = setup(t);
    const frameRate = FrameRate.adaptive();
    for (const [search, options, expected, samples] of [
      ["", {}, FrameRate.display(), undefined],
      ["", { frameRate }, frameRate, undefined],
      ["?max-fps=10&samples=0", { frameRate }, FrameRate.capped(10), 0]
    ] as const) {
      const created = await create(search, options);
      assert.deepEqual(created.options?.frameRate, expected);
      assert.equal(created.samples, samples);
    }
  });

  test("loads behind no loading screen, or swaps the scene of a running runtime", async() => {
    const calls: unknown[] = [];
    const scene = {} as Systems.Scene;
    for (const running of [false, true]) {
      await new EditorRuntime(fakeRuntime({
        running,
        load: async(options: unknown) => void calls.push(options),
        nextFrame: async() => void calls.push("frame"),
        world: {
          sceneManager: {
            loadScene: (loaded: unknown) => {
              return { done: Promise.resolve(calls.push(loaded)) };
            }
          }
        }
      }), HOST_PARAMS.read("")).load(scene);
    }

    assert.deepEqual(calls, [
      {
        scene,
        skipLoadingScreen: true
      },
      scene,
      "frame"
    ]);
  });

  test("draws a frame with the project options it is given", () => {
    let frames = 0;
    const world = {
      context: { runtimeOptions: {} },
      invalidate: () => {
        frames++;
      }
    };
    const options = { voxelmap: { regions: "xy" } };

    new EditorRuntime(fakeRuntime({ world }), HOST_PARAMS.read("")).applyOptions(options);

    assert.deepEqual(world.context.runtimeOptions, options);
    assert.equal(frames, 1);
  });

  test("shows the profiler dock as the preferences say, and persists its toggle", () => {
    const mounts: ProfilerOptions[] = [];
    const editorRuntime = new EditorRuntime(fakeRuntime({
      viewHelper: null,
      metrics: {
        hud: null,
        mountProfiler: (options: ProfilerOptions) => {
          mounts.push(options);

          return Promise.withResolvers().promise;
        }
      }
    }), HOST_PARAMS.read(""));
    const preferences = new Preferences({
      overrides: [["runtime", { profiler: true }]]
    });
    editorRuntime.follow(preferences);
    const page = createProfilerPage();

    editorRuntime.profiler.attach({
      root: page.root,
      logger: captureLogs().logger
    });
    assert.equal(page.dock.hidden, false);
    assert.equal(mounts[0].target, page.frame);

    editorRuntime.profiler.toggle();
    assert.equal(page.dock.hidden, true);
    assert.equal(preferences.overrides("runtime")?.profiler ?? false, false);
  });
});
