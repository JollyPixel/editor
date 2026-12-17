// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { CameraComponent } from "../../src/components/camera/Camera.ts";
import type { RuntimeOptions } from "../../src/runtime/Runtime.ts";
import { constructRuntime } from "./helpers/constructRuntime.ts";
import { FakeRenderer } from "./helpers/FakeRenderer.ts";
import { stubProperty } from "../helpers/stubProperty.ts";

function createRuntime(
  options: RuntimeOptions = {}
) {
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  const renderer = new FakeRenderer(canvas);
  const runtime = constructRuntime(canvas, renderer, options);

  return {
    runtime,
    renderer,
    dispose(): void {
      runtime.dispose();
      canvas.remove();
    }
  };
}

function createRecordingLogger() {
  const lines: string[] = [];
  const metas: Array<Record<string, unknown> | undefined> = [];
  function record(
    line: string,
    meta?: Record<string, unknown>
  ): void {
    lines.push(line);
    metas.push(meta);
  }
  const logger = new Systems.Logger({
    level: "debug",
    namespaces: ["*"],
    adapter: {
      log: record,
      warn: record,
      error: record
    }
  }).child({ namespace: "runtime" });

  return {
    logger,
    lines,
    metas
  };
}

describe("Runtime device loss", () => {
  stubProperty(globalThis.navigator, "getGamepads", () => []);

  test("logs the lost device as an error", () => {
    const { logger, lines, metas } = createRecordingLogger();
    const { renderer, dispose } = createRuntime({ logger });

    renderer.emit("deviceLost", {
      api: "WebGPU",
      message: "GPU reset",
      reason: "unknown"
    });

    assert.deepStrictEqual(lines, [
      "[ERROR] [runtime] GPU device lost, reload the page to render again"
    ]);
    assert.deepStrictEqual(metas, [
      {
        api: "WebGPU",
        message: "GPU reset",
        reason: "unknown"
      }
    ]);
    dispose();
  });
});

describe("Runtime covered camera", () => {
  stubProperty(globalThis.navigator, "getGamepads", () => []);

  test("warns with the actors of both cameras", () => {
    const { logger, lines, metas } = createRecordingLogger();
    const { runtime, renderer, dispose } = createRuntime({ logger });
    const camera = runtime.world.createActor("overview")
      .addComponentAndGet(CameraComponent, { projectionMode: "orthographic" });
    const by = runtime.world.createActor("player")
      .addComponentAndGet(CameraComponent);

    renderer.emit("cameraCovered", { camera, by });

    assert.deepStrictEqual(lines, [
      "[WARN] [runtime] Camera not drawn, another one covers it"
    ]);
    assert.deepStrictEqual(metas, [
      {
        camera: "overview (OrthographicCamera)",
        coveredBy: "player (PerspectiveCamera)"
      }
    ]);
    dispose();
  });
});

describe("Runtime renderer metrics", () => {
  stubProperty(globalThis.navigator, "getGamepads", () => []);

  test("latches the renderer counters on every draw until disposed", () => {
    const { runtime, renderer, dispose } = createRuntime();
    const { render } = renderer.source.info;

    renderer.on("draw", () => {
      render.drawCalls++;
    });

    render.drawCalls = 11;
    render.triangles = 300;
    renderer.draw();
    render.drawCalls = 0;

    assert.equal(runtime.metrics.renderer.frame.drawCalls, 12);
    assert.equal(runtime.metrics.renderer.frame.triangles, 300);

    dispose();
    render.drawCalls = 7;
    renderer.draw();
    assert.equal(runtime.metrics.renderer.frame.drawCalls, 12);
  });
});

describe("Runtime pixel ratio", () => {
  stubProperty(globalThis.navigator, "getGamepads", () => []);

  test("fits the pixel ratio to the device on load", async() => {
    const { runtime, renderer, dispose } = createRuntime();

    await runtime.load({
      skipLoadingScreen: true
    });

    assert.equal(renderer.source.pixelRatios.length, 1);
    dispose();
  });
});

describe("Runtime logger", () => {
  stubProperty(globalThis.navigator, "getGamepads", () => []);

  test("hands its logger to the world", () => {
    const logger = new Systems.Logger({ level: "void" });
    const { runtime, dispose } = createRuntime({ logger });

    assert.strictEqual(runtime.world.logger, logger);
    dispose();
  });
});
