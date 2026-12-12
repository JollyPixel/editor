// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import {
  CaptureRecorder,
  StatsRecorder
} from "@jolly-pixel/profiler";
import {
  FrameCadence,
  GameLoop,
  ManualFrameSource
} from "@jolly-pixel/loop";

// Import Internal Dependencies
import { RuntimeMetrics } from "../../src/metrics/RuntimeMetrics.ts";
import { OverlayLayer } from "../../src/overlay/OverlayLayer.ts";

function createMetrics() {
  const canvas = document.createElement("canvas");
  document.body.appendChild(canvas);
  const recorder = new StatsRecorder();
  const overlay = new OverlayLayer(canvas);
  const loop = new GameLoop({ source: new ManualFrameSource() });
  const metrics = new RuntimeMetrics(
    {
      metrics: [
        {
          id: "calls",
          label: "draw calls",
          sample: () => 0
        }
      ]
    },
    {
      recorder,
      overlay,
      loop,
      cadence: new FrameCadence(loop.scheduler),
      keyboard: {
        on: () => undefined,
        off: () => undefined
      },
      captures: new CaptureRecorder(recorder)
    }
  );

  return {
    recorder,
    overlay,
    metrics,
    dispose(): void {
      metrics.dispose();
      overlay.dispose();
      canvas.remove();
    }
  };
}

describe("RuntimeMetrics", () => {
  it("registers the renderer source on the recorder", () => {
    const { recorder, dispose } = createMetrics();
    const ids = recorder.definitions.map(({ id }) => id);

    assert.ok(ids.includes("calls"));
    dispose();
  });

  it("mounts the HUD and the profiler drawer an option asks for", async() => {
    const { metrics, overlay, dispose } = createMetrics();

    await metrics.mount({
      profiler: {
        hidden: true
      }
    });

    assert.ok(metrics.hud);
    assert.ok(metrics.profiler);
    assert.equal(overlay.element.childElementCount, 1);
    assert.ok(document.querySelector("jolly-dock")?.contains(metrics.profiler.element));
    dispose();
    assert.equal(document.querySelector("jolly-dock"), null);
  });

  it("leaves the mounted HUD in place when mount is false", async() => {
    const { metrics, overlay, dispose } = createMetrics();
    const hud = await metrics.mountHud();

    await metrics.mount({ mount: false });

    assert.strictEqual(metrics.hud, hud);
    assert.equal(overlay.element.childElementCount, 1);
    dispose();
  });

  it("keeps one HUD, replacing it on every mount", async() => {
    const { metrics, overlay, dispose } = createMetrics();

    const first = await metrics.mountHud();
    const second = await metrics.mountHud();

    assert.strictEqual(metrics.hud, second);
    assert.notStrictEqual(first, second);
    assert.equal(overlay.element.childElementCount, 1);
    dispose();
  });

  it("unmounts the profiler when its signal aborts", async() => {
    const { metrics, dispose } = createMetrics();
    const host = document.createElement("div");
    const controller = new AbortController();

    await metrics.mountProfiler({
      target: host,
      signal: controller.signal
    });
    controller.abort();

    assert.equal(metrics.profiler, null);
    assert.equal(host.childElementCount, 0);
    dispose();
  });

  it("skips a mount aborted before it resolves and keeps the current profiler", async() => {
    const { metrics, dispose } = createMetrics();
    const host = document.createElement("div");
    const current = await metrics.mountProfiler({ target: host });
    const controller = new AbortController();

    const mounting = metrics.mountProfiler({
      target: host,
      signal: controller.signal
    });
    controller.abort();
    await mounting;

    assert.strictEqual(metrics.profiler, current);
    assert.equal(host.childElementCount, 3);
    dispose();
  });

  it("keeps one profiler, replacing it on every mount", async() => {
    const { metrics, dispose } = createMetrics();
    const host = document.createElement("div");

    const first = await metrics.mountProfiler({ target: host });
    const second = await metrics.mountProfiler({ target: host });

    assert.strictEqual(metrics.profiler, second);
    assert.notStrictEqual(first, second);
    assert.equal(host.childElementCount, 3);
    dispose();
  });

  it("dispose removes the HUD and the profiler", async() => {
    const { metrics, overlay, dispose } = createMetrics();
    const host = document.createElement("div");
    await metrics.mountHud();
    await metrics.mountProfiler({ target: host });

    metrics.dispose();

    assert.strictEqual(metrics.hud, null);
    assert.strictEqual(metrics.profiler, null);
    assert.equal(overlay.element.childElementCount, 0);
    assert.equal(host.childElementCount, 0);
    dispose();
  });
});
