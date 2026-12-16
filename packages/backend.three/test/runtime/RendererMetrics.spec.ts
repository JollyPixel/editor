// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import type * as THREE from "three/webgpu";

// Import Internal Dependencies
import { RendererMetrics } from "../../src/runtime/RendererMetrics.ts";

interface FakeRenderer {
  backend: { trackTimestamp?: boolean; };
  resolveTimestampsAsync: (type: string) => Promise<number | undefined>;
  info: {
    render: { drawCalls: number; triangles: number; };
    memory: {
      geometries: number;
      textures: number;
      programs: number;
      attributesSize: number;
      indexAttributesSize: number;
      texturesSize: number;
    };
  };
}

function makeRenderer(): FakeRenderer {
  return {
    backend: {},
    resolveTimestampsAsync: () => Promise.resolve(undefined),
    info: {
      render: {
        drawCalls: 12,
        triangles: 300
      },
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
}

function readSample(
  metrics: RendererMetrics,
  id: string
): number {
  const metric = metrics.metrics.find((candidate) => candidate.id === id);
  assert.ok(metric?.sample, `no sampled metric named ${id}`);

  return metric.sample();
}

function createMetrics(
  renderer: FakeRenderer
): RendererMetrics {
  return new RendererMetrics(renderer as unknown as THREE.WebGPURenderer);
}

describe("RendererMetrics", () => {
  it("reads the live counters until a frame is captured", () => {
    const renderer = makeRenderer();
    const metrics = createMetrics(renderer);

    assert.equal(readSample(metrics, "calls"), 12);
    assert.equal(readSample(metrics, "renderedTriangles"), 300);
  });

  it("holds the captured frame after the renderer resets its counters", () => {
    const renderer = makeRenderer();
    const metrics = createMetrics(renderer);

    metrics.captureFrame();
    renderer.info.render.drawCalls = 0;
    renderer.info.render.triangles = 0;
    renderer.info.memory.textures = 5;

    assert.equal(readSample(metrics, "calls"), 12);
    assert.equal(readSample(metrics, "renderedTriangles"), 300);
    assert.deepEqual(metrics.frame, {
      drawCalls: 12,
      triangles: 300,
      geometries: 4,
      textures: 5
    });
  });

  it("reads memory counters live, which the renderer never resets", () => {
    const renderer = makeRenderer();
    const metrics = createMetrics(renderer);

    renderer.info.memory.geometries = 9;
    assert.equal(readSample(metrics, "geometries"), 9);
    assert.equal(readSample(metrics, "textures"), 2);
  });

  it("reads GPU memory in bytes, vertex and index buffers together", () => {
    const renderer = makeRenderer();
    const metrics = createMetrics(renderer);

    assert.equal(readSample(metrics, "geometryMemory"), 5120);
    assert.equal(readSample(metrics, "textureMemory"), 2048);

    renderer.info.memory.attributesSize = 0;
    assert.equal(readSample(metrics, "geometryMemory"), 1024);
  });

  it("adds no GPU time unless the backend kept timestamp tracking", () => {
    const untracked = makeRenderer();
    const unsupported = makeRenderer();
    unsupported.backend.trackTimestamp = false;

    for (const renderer of [untracked, unsupported]) {
      const ids = createMetrics(renderer).metrics.map((metric) => metric.id);
      assert.equal(ids.includes("gpuTime"), false);
    }
  });

  it("samples the GPU time resolved after each drawn frame", async() => {
    const renderer = makeRenderer();
    renderer.backend.trackTimestamp = true;
    const durations = [2.5, undefined];
    const resolved: string[] = [];
    renderer.resolveTimestampsAsync = (type) => {
      resolved.push(type);

      return Promise.resolve(durations.shift());
    };
    const metrics = createMetrics(renderer);

    assert.equal(readSample(metrics, "gpuTime"), 0);

    metrics.captureFrame();
    await setImmediate();
    assert.equal(readSample(metrics, "gpuTime"), 2.5);

    metrics.captureFrame();
    await setImmediate();
    assert.equal(readSample(metrics, "gpuTime"), 2.5);
    assert.deepEqual(resolved, ["render", "render"]);
  });

  it("reuses the pass timestamp and skips unsupported timer queries", () => {
    const renderer = makeRenderer();
    renderer.backend.trackTimestamp = true;
    Object.assign(renderer.info.render, { timestamp: 2.75 });
    renderer.resolveTimestampsAsync = () => assert.fail("duplicate timestamp query");

    const metrics = createMetrics(renderer);
    metrics.captureFrame(true);

    assert.equal(metrics.gpuTime, 2.75);

    Object.assign(renderer.backend, { hasTimestamp: false });
    assert.equal(createMetrics(renderer).gpuTime, null);
  });

  it("reads the shader programs the renderer keeps", () => {
    const renderer = makeRenderer();
    const metrics = createMetrics(renderer);

    renderer.info.memory.programs = 7;
    assert.equal(readSample(metrics, "programs"), 7);
  });

  it("files the metrics under Draw, Memory and Resources, only draw calls in the tile", () => {
    const metrics = createMetrics(makeRenderer());

    assert.deepEqual(
      metrics.metrics.map(({ id, group }) => [id, group]),
      [
        ["calls", "Draw"],
        ["renderedTriangles", "Draw"],
        ["geometryMemory", "Memory"],
        ["textureMemory", "Memory"],
        ["geometries", "Resources"],
        ["textures", "Resources"],
        ["programs", "Resources"]
      ]
    );
    for (const metric of metrics.metrics) {
      assert.equal(metric.tile, metric.id === "calls");
      assert.equal(
        metric.unit,
        metric.id.endsWith("Memory") ? "bytes" : "count"
      );
    }
  });

  it("puts every metric in the tile when told so", () => {
    const metrics = new RendererMetrics(
      makeRenderer() as unknown as THREE.WebGPURenderer,
      { tile: true }
    );

    assert.ok(metrics.metrics.every((metric) => metric.tile === true));
  });

  it("keeps draw calls out of the tile when told so", () => {
    const metrics = new RendererMetrics(
      makeRenderer() as unknown as THREE.WebGPURenderer,
      { tile: false }
    );

    assert.ok(metrics.metrics.every((metric) => metric.tile === false));
  });
});
