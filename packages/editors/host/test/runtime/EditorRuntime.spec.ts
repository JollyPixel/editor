// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Systems } from "@jolly-pixel/ecs";
import {
  type MetricsPanel,
  type MetricsPanelOptions
} from "@jolly-pixel/runtime";
import {
  FrameRate,
  Runtime,
  type RuntimeLoadOptions,
  type RuntimeOptions
} from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import { EditorRuntime } from "#src/runtime/EditorRuntime.ts";
import { HOST_PARAMS } from "#src/launch/HostParams.ts";
import type { RenderCap } from "#src/runtime/EnergySaving.ts";
import { captureLogs } from "../helpers/logs.ts";

function uncappedLoop(): { scheduler: RenderCap; } {
  return {
    scheduler: {
      maxFps: Infinity
    }
  };
}

function recordingRuntime(
  loads: Array<RuntimeLoadOptions>
): Runtime {
  const runtime: Pick<Runtime, "load"> & {
    loop: { scheduler: RenderCap; };
  } = {
    loop: uncappedLoop(),
    load: (options = {}) => {
      loads.push(options);

      return Promise.resolve();
    }
  };

  return runtime as Runtime;
}

function recordCreates(
  t: TestContext
): Array<RuntimeOptions | undefined> {
  const created: Array<RuntimeOptions | undefined> = [];
  const runtime = {
    loop: uncappedLoop(),
    world: {
      input: {
        keyboard: {
          addGuard: () => undefined
        }
      }
    }
  } as unknown as Runtime;
  t.mock.method(Runtime, "create", (_canvas: unknown, options?: RuntimeOptions) => {
    created.push(options);

    return Promise.resolve(runtime);
  });

  return created;
}

describe("EditorRuntime", () => {
  const scene = {} as Systems.Scene;

  test("renders on demand only inside a shell or when the render param asks for it", async(t) => {
    const created = recordCreates(t);

    await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read(""),
      inShell: true
    });
    await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read("?render=continuous"),
      inShell: true
    });
    await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read(""),
      inShell: true,
      renderOnDemand: false
    });
    await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read(""),
      inShell: false
    });
    await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read("?render=on-demand"),
      inShell: false
    });

    assert.deepEqual(
      created.map((options) => options?.renderOnDemand),
      [true, false, false, false, true]
    );
  });

  test("the gpu-time param turns on timestamps and keeps the editor renderer options", async(t) => {
    const created = recordCreates(t);
    const renderer = {
      webgpu: {
        antialias: false
      }
    };

    await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read("?gpu-time"),
      inShell: true,
      renderer
    });
    await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read(""),
      inShell: true,
      renderer
    });

    assert.deepEqual(
      created.map((options) => options?.renderer?.webgpu),
      [
        {
          antialias: false,
          trackTimestamp: true
        },
        {
          antialias: false
        }
      ]
    );
  });

  test("renders at the display rate, the frameRate option, or the max-fps param over both", async(t) => {
    const created = recordCreates(t);

    const capped = await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read("?max-fps=10&samples=0"),
      frameRate: FrameRate.adaptive()
    });
    const uncapped = await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read("")
    });
    await EditorRuntime.create("canvas", {
      params: HOST_PARAMS.read(""),
      frameRate: FrameRate.adaptive()
    });

    assert.deepEqual(
      created.map((options) => options?.frameRate),
      [FrameRate.capped(10), FrameRate.display(), FrameRate.adaptive()]
    );
    assert.equal(capped.samples, 0);
    assert.equal(uncapped.samples, undefined);
  });

  test("loads the scene behind no loading screen", async() => {
    const loads: Array<RuntimeLoadOptions> = [];
    const editorRuntime = new EditorRuntime(
      recordingRuntime(loads),
      HOST_PARAMS.read("")
    );

    await editorRuntime.load(scene);

    assert.deepEqual(loads, [{
      scene,
      skipLoadingScreen: true
    }]);
  });

  test("mounts a hidden floating performance pane until disposed", () => {
    const mounts: MetricsPanelOptions[] = [];
    const runtime = {
      loop: uncappedLoop(),
      metrics: {
        mountPanel: (options: MetricsPanelOptions = {}) => {
          mounts.push(options);

          return Promise.withResolvers<MetricsPanel>().promise;
        }
      }
    };
    const target = document.createElement("div");

    const editorRuntime = new EditorRuntime(
      runtime as Runtime,
      HOST_PARAMS.read("")
    );

    const dispose = editorRuntime.mountPerformancePane({
      target,
      storageKey: "test:performance",
      logger: captureLogs().logger
    });
    const [{ signal, ...options }] = mounts;

    assert.deepEqual(options, {
      target,
      floating: true,
      key: "performance",
      title: "Performance",
      storageKey: "test:performance",
      hidden: true
    });
    assert.equal(signal?.aborted, false);

    dispose();
    assert.equal(signal?.aborted, true);
  });
});
