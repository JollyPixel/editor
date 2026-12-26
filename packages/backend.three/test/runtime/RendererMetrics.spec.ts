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
  backend: { trackTimestamp?: boolean; hasTimestamp?: boolean; } = {},
  options?: RendererMetricsOptions
) {
  const renderer = {
    backend,
    resolveTimestampsAsync: (_type: string): Promise<number | undefined> => Promise.resolve(undefined),
    info: {
      render: { drawCalls: 12, triangles: 300, timestamp: 2.75 },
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
      assert.ok(setup({}, { tile }).metrics.metrics.every((metric) => metric.tile === tile));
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

  it("adds no GPU time unless the backend keeps timestamps", () => {
    for (const backend of [
      {},
      { trackTimestamp: false },
      { trackTimestamp: true, hasTimestamp: false }
    ]) {
      const { metrics, samples } = setup(backend);

      assert.equal(metrics.gpuTime, null);
      assert.equal("gpuTime" in samples(), false);
    }
  });

  it("samples the GPU time resolved after each drawn frame", async() => {
    const { renderer, metrics, samples } = setup({ trackTimestamp: true, hasTimestamp: true });
    const durations = [2.5, undefined];
    const resolved: string[] = [];
    renderer.resolveTimestampsAsync = (type) => {
      resolved.push(type);

      return Promise.resolve(durations.shift());
    };
    assert.equal(samples().gpuTime, 0);
    for (let frame = 0; frame < 2; frame++) {
      metrics.captureFrame();
      await setImmediate();
      assert.equal(samples().gpuTime, 2.5);
    }

    metrics.captureFrame(true);
    assert.equal(metrics.gpuTime, 2.75, "the pass timestamp is reused");
    assert.deepEqual(resolved, ["render", "render"]);
  });
});
