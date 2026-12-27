// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import type * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  RendererMetrics,
  type RendererMetricsOptions
} from "../../src/runtime/RendererMetrics.ts";

function setup(
  options?: RendererMetricsOptions,
  hasTimestamp = false
) {
  const durations: (number | null)[] = [];
  const active = new Set<symbol>();
  const backend = {
    hasTimestamp,
    beginTimer: () => {
      const timer = Symbol("timer");
      active.add(timer);

      return timer;
    },
    endTimer: (timer: symbol) => {
      active.delete(timer);
      const delta = durations.shift() ?? null;

      return Promise.resolve(delta === null ? null : { delta });
    }
  };
  const renderer = {
    backend,
    info: {
      render: { drawCalls: 12, triangles: 300 },
      memory: {
        geometries: 4,
        textures: 2,
        programs: 3,
        attributesSize: 4096,
        indexAttributesSize: 1024,
        texturesSize: 2048
      }
    }
  };
  const metrics = new RendererMetrics(renderer as unknown as THREE.WebGPURenderer, options);

  return {
    renderer,
    metrics,
    durations,
    active,
    samples: () => Object.fromEntries(metrics.metrics.map(({ id, sample }) => [id, sample?.()]))
  };
}

describe("RendererMetrics", () => {
  it("files the metrics under Draw, Memory and Resources, only draw calls in the tile", () => {
    assert.deepEqual(
      setup().metrics.metrics.map(({ id, group, unit, tile }) => [id, group, unit, tile]),
      [
        ["calls", "Draw", "count", true],
        ["renderedTriangles", "Draw", "count", false],
        ["geometryMemory", "Memory", "bytes", false],
        ["textureMemory", "Memory", "bytes", false],
        ["geometries", "Resources", "count", false],
        ["textures", "Resources", "count", false],
        ["programs", "Resources", "count", false]
      ]
    );
    for (const tile of [true, false]) {
      assert.ok(setup({ tile }).metrics.metrics.every((metric) => metric.tile === tile));
    }
  });

  it("holds the captured draws after the renderer resets them, and reads memory live", () => {
    const { renderer: { info }, metrics, samples } = setup();
    const live = {
      calls: 12,
      renderedTriangles: 300,
      geometryMemory: 5120,
      textureMemory: 2048,
      geometries: 4,
      textures: 2,
      programs: 3
    };
    assert.deepEqual(samples(), live);

    metrics.captureFrame();
    Object.assign(info.render, { drawCalls: 0, triangles: 0 });
    Object.assign(info.memory, { geometries: 9, textures: 5, programs: 7, attributesSize: 0 });
    assert.deepEqual(samples(), {
      ...live,
      geometryMemory: 1024,
      geometries: 9,
      textures: 5,
      programs: 7
    });
    assert.deepEqual(metrics.frame, {
      drawCalls: 12,
      triangles: 300,
      geometries: 9,
      textures: 5
    });
  });

  it("adds no GPU time unless it is requested and the device has timestamps", () => {
    for (const [gpuTime, hasTimestamp] of [[false, true], [true, false]]) {
      const { metrics, samples, active } = setup({ gpuTime }, hasTimestamp);
      metrics.beginFrame();

      assert.equal(metrics.gpuTime, null);
      assert.equal("gpuTime" in samples(), false);
      assert.equal(active.size, 0);
    }
  });

  it("samples the GPU time of each drawn frame, keeping the last one when a readback fails", async() => {
    const { metrics, samples, durations } = setup({ gpuTime: true }, true);
    durations.push(2.5, null);
    assert.equal(samples().gpuTime, 0);
    for (let frame = 0; frame < 2; frame++) {
      metrics.beginFrame();
      metrics.captureFrame();
      await setImmediate();
      assert.equal(samples().gpuTime, 2.5);
    }
  });

  it("ends the timer of a frame that never presented", () => {
    const { metrics, active } = setup({ gpuTime: true }, true);
    metrics.beginFrame();
    metrics.beginFrame();
    assert.equal(active.size, 1);

    metrics.captureFrame();
    assert.equal(active.size, 0);
  });
});
