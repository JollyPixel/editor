// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetCatalog } from "@jolly-pixel/asset";
import { Systems } from "@jolly-pixel/ecs";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import { CameraComponent } from "../../src/components/camera/Camera.ts";
import {
  Runtime,
  type RuntimeOptions
} from "../../src/runtime/Runtime.ts";
import { ThreeRuntimeBackend } from "../../src/runtime/ThreeRuntimeBackend.ts";
import { stubProperty } from "../helpers/stubProperty.ts";

class FakeSource {
  readonly backend = {};
  readonly info = {
    render: { drawCalls: 0, triangles: 0 },
    memory: { geometries: 0, textures: 0 }
  };
  loop: ((time: number) => void) | null = null;

  setAnimationLoop(
    callback: ((time: number) => void) | null
  ): void {
    this.loop = callback;
  }
}

class FakeRenderer extends Emitter<Record<string, (...args: any[]) => void>> {
  readonly source = new FakeSource();
  readonly renderComponents = [];
  readonly adaptPixelRatio = mock.fn();
  readonly observeResize = mock.fn();
  readonly unobserveResize = mock.fn();
  readonly clear = mock.fn();
  readonly dispose = mock.fn();
  readonly canvas: HTMLCanvasElement;
  draws = 0;

  constructor(
    canvas: HTMLCanvasElement
  ) {
    super();
    this.canvas = canvas;
  }

  draw(): void {
    this.draws++;
    this.emit("draw");
    this.emit("presented");
  }
}

function createRuntime(
  options: RuntimeOptions = {}
) {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const renderer = new FakeRenderer(canvas);
  const lines: unknown[][] = [];
  function record(
    ...line: unknown[]
  ): void {
    lines.push(line);
  }
  const logger = new Systems.Logger({
    level: "warn",
    namespaces: ["*"],
    adapter: { log: record, warn: record, error: record }
  }).child({ namespace: "runtime" });
  const backend = Reflect.construct(ThreeRuntimeBackend, [
    renderer,
    new AssetCatalog([]),
    logger,
    { audio: {}, ...options }
  ]);
  const runtime: Runtime = Reflect.construct(Runtime, [canvas, backend, { ...options, logger }]);
  let now = 0;

  return {
    runtime,
    renderer,
    lines,
    logger,
    tick(
      count = 1,
      step = 16
    ): void {
      for (let index = 0; index < count; index++) {
        now += step;
        renderer.source.loop?.(now);
      }
    },
    skip(
      ms: number
    ): void {
      now += ms;
    },
    [Symbol.dispose](): void {
      runtime.dispose();
      canvas.remove();
    }
  };
}

describe("Runtime", () => {
  stubProperty(globalThis.navigator, "getGamepads", () => []);

  test("logs a lost device and a covered camera on the logger it hands to the world", () => {
    using context = createRuntime();
    const { runtime, renderer, lines, logger } = context;
    const info = { api: "WebGPU", message: "GPU reset", reason: "unknown" };
    renderer.emit("deviceLost", info);
    renderer.emit("cameraCovered", {
      camera: runtime.world.createActor("overview")
        .addComponentAndGet(CameraComponent, { projectionMode: "orthographic" }),
      by: runtime.world.createActor("player").addComponentAndGet(CameraComponent)
    });

    assert.strictEqual(runtime.world.logger, logger);
    assert.deepStrictEqual(lines, [
      ["[ERROR] [runtime] GPU device lost, reload the page to render again", info],
      ["[WARN] [runtime] Camera not drawn, another one covers it", {
        camera: "overview (OrthographicCamera)",
        coveredBy: "player (PerspectiveCamera)"
      }]
    ]);
  });

  test("gives behaviors its running loop through the world", () => {
    using context = createRuntime();
    const { runtime, tick } = context;
    runtime.start();
    tick();
    runtime.world.loop.timeScale = 0.5;
    tick();

    assert.strictEqual(runtime.world.loop, runtime.loop);
    assert.strictEqual(runtime.world.time.delta, 0.008);
    assert.strictEqual(runtime.world.time.unscaledDelta, 0.016);
  });

  test("latches the renderer counters on every draw until disposed", () => {
    const context = createRuntime();
    const { runtime, renderer } = context;
    const { render } = renderer.source.info;
    renderer.on("draw", () => {
      render.drawCalls++;
    });
    Object.assign(render, { drawCalls: 11, triangles: 300 });
    renderer.draw();
    render.drawCalls = 0;
    assert.partialDeepStrictEqual(runtime.metrics.renderer.frame, { drawCalls: 12, triangles: 300 });

    context[Symbol.dispose]();
    render.drawCalls = 7;
    renderer.draw();
    assert.equal(runtime.metrics.renderer.frame.drawCalls, 12);
  });

  test("fits the pixel ratio to the device on load", async() => {
    using context = createRuntime({ viewHelper: true });
    const { runtime, renderer } = context;
    await runtime.load({ skipLoadingScreen: true });

    assert.equal(renderer.adaptPixelRatio.mock.callCount(), 1);
    assert.equal(runtime.viewHelper?.position, "bottom-right");
  });
});

describe("Runtime renderOnDemand", () => {
  stubProperty(globalThis.navigator, "getGamepads", () => []);

  function createIdle(
    options: RuntimeOptions = {}
  ) {
    const context = createRuntime({
      renderOnDemand: true,
      loop: { idleDelay: 0 },
      ...options
    });
    context.runtime.start();
    context.tick(10);

    return context;
  }

  test("stays continuous unless enabled", () => {
    using context = createIdle({ renderOnDemand: false });
    const { runtime, renderer } = context;

    assert.equal(runtime.renderOnDemand, false);
    assert.equal(runtime.loop.sleeping, false);
    assert.equal(renderer.draws, 10);
  });

  test("goes idle after the first frame and its trailing frames", () => {
    using context = createIdle();
    const { runtime, renderer } = context;

    assert.deepEqual([runtime.loop.sleeping, runtime.loop.running], [true, true]);
    assert.equal(renderer.source.loop, null);
    assert.equal(renderer.draws, 3);
  });

  for (const [cause, wake] of [
    ["DOM input anywhere in the page", () => {
      document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
    }],
    ["compiled pipelines", ({ renderer }) => renderer.emit("compiled")],
    ["an invalidated world", ({ runtime }) => runtime.world.invalidate()],
    ["nextFrame()", async({ runtime, tick }) => {
      const frame = runtime.nextFrame();
      tick();
      await frame;
    }]
  ] satisfies [string, (context: ReturnType<typeof createIdle>) => unknown][]) {
    test(`wakes on ${cause}`, async() => {
      using context = createIdle();
      await wake(context);

      assert.equal(context.runtime.loop.sleeping, false);
      assert.notEqual(context.renderer.source.loop, null);
    });
  }

  test("goes idle two seconds after the pointer rests on the canvas", () => {
    using context = createRuntime({ renderOnDemand: true });
    const { runtime, tick } = context;
    runtime.start();
    runtime.canvas.dispatchEvent(new MouseEvent("mouseenter"));
    runtime.canvas.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
    tick(124);
    assert.equal(runtime.loop.sleeping, false);
    tick(10);
    assert.equal(runtime.loop.sleeping, true);
  });

  test("stops listening for input once stopped", () => {
    using context = createIdle();
    const { runtime, renderer } = context;
    runtime.stop();
    document.dispatchEvent(new KeyboardEvent("keydown"));

    assert.equal(renderer.source.loop, null);
  });

  test("the first frame after a wake carries no idle time", () => {
    using context = createIdle();
    const { runtime, tick, skip } = context;
    const deltas: number[] = [];
    runtime.world.on("beforeUpdate", (dt) => deltas.push(dt));
    skip(60_000);
    runtime.world.invalidate();
    tick();

    assert.deepEqual(deltas, [0]);
  });

  test("world.keepAlive() renders until its predicate turns false", () => {
    using context = createRuntime({ renderOnDemand: true, loop: { idleDelay: 0 } });
    const { runtime, renderer, tick } = context;
    let animating = true;
    runtime.start();
    runtime.world.keepAlive(() => animating);
    tick(50);
    assert.equal(renderer.draws, 50);

    animating = false;
    tick(50);
    assert.equal(runtime.loop.sleeping, true);
  });

  test("a capped runtime keeps running until the owed frames render", () => {
    using context = createRuntime({ renderOnDemand: true, loop: { idleDelay: 0 } });
    const { runtime, renderer, tick } = context;
    runtime.loop.scheduler.maxFps = 10;
    runtime.start();
    tick(1, 4);
    const { draws } = renderer;
    runtime.world.invalidate();
    tick(10, 4);
    assert.equal(runtime.loop.sleeping, false);
    assert.equal(renderer.draws, draws);

    tick(100, 4);
    assert.equal(renderer.draws, draws + 3);
    assert.equal(runtime.loop.sleeping, true);
  });
});
