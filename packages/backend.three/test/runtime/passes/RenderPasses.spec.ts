// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  CaptureRecorder,
  StatsRecorder
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import {
  PassInspector,
  type RenderPassFrame
} from "../../../src/runtime/passes/PassInspector.ts";
import {
  RenderPasses,
  rendererTimestamps,
  type RenderPassesOptions
} from "../../../src/runtime/passes/RenderPasses.ts";
import { recordPassSpans } from "../../../src/runtime/passes/recordPassSpans.ts";

function named<TObject extends THREE.Object3D>(
  object: TObject,
  name = ""
): TObject {
  object.name = name;

  return object;
}

function createTimestamps(
  tracksTimestamps: boolean
) {
  const values = new Map<string, number>();

  return {
    values,
    tracksTimestamps,
    resolve: () => Promise.resolve(),
    read: (uid: string) => values.get(uid) ?? null
  };
}

function createInspector(
  tracksTimestamps = false,
  source?: object
) {
  const frames: RenderPassFrame[] = [];
  const timestamps = createTimestamps(tracksTimestamps);
  let time = 0;
  const inspector = new PassInspector(
    timestamps,
    (frame) => frames.push(frame),
    () => time++,
    source as THREE.WebGPURenderer
  );

  return { frames, timestamps, inspector };
}

function renderFrame(
  inspector: PassInspector,
  frame = 0
): void {
  inspector.begin();
  inspector.beginRender(`1:f${frame}`, new THREE.Scene(), named(new THREE.Camera(), "Main"));
  inspector.beginRender(`2:f${frame}`, named(new THREE.Scene(), "Shadow"), new THREE.Camera());
  inspector.finishRender();
  inspector.finishRender();
  inspector.finish();
}

describe("PassInspector", () => {
  it("times nested passes on the CPU, reporting each at once without timestamps", () => {
    const { frames, inspector } = createInspector();
    renderFrame(inspector);

    assert.deepEqual(frames, [{
      passes: [
        { name: "Scene (Main)", kind: "render", start: 0, duration: 3, selfTime: 2, gpu: null },
        { name: "Shadow", kind: "render", start: 1, duration: 1, selfTime: 1, gpu: null }
      ]
    }]);
  });

  it("waits for the GPU timestamps of a frame before reporting it", async() => {
    const { frames, timestamps, inspector } = createInspector(true);
    renderFrame(inspector, 7);
    await setImmediate();
    assert.equal(frames.length, 0);

    timestamps.values.set("1:f7", 1.5).set("2:f7", 0.5);
    renderFrame(inspector, 8);
    await setImmediate();
    assert.equal(frames.length, 1);
    assert.deepEqual(frames[0].passes.map((pass) => pass.gpu), [1.5, 0.5]);
  });

  it("reports frames without GPU times after eight newer ones, or a failed resolve", async() => {
    const { frames, timestamps, inspector } = createInspector(true);
    timestamps.resolve = () => Promise.reject(new Error("device lost"));
    for (let frame = 0; frame < 9; frame++) {
      renderFrame(inspector, frame);
    }
    assert.equal(frames.length, 1);
    assert.equal(frames[0].passes[0].gpu, null);
    await setImmediate();
    assert.equal(frames.length, 9);
  });

  it("ignores passes outside a frame and frames without passes", () => {
    const { frames, inspector } = createInspector();
    inspector.beginRender("1:f1", new THREE.Scene(), new THREE.Camera());
    inspector.finishRender();
    inspector.begin();
    inspector.finish();

    assert.equal(frames.length, 0);
  });

  it("counts each submission in its innermost pass and restores the counter", () => {
    const info = {
      frame: 9,
      render: { drawCalls: 1 },
      update(..._submission: unknown[]) {
        this.render.drawCalls++;
      }
    };
    const original = info.update;
    const { frames, inspector } = createInspector(false, {
      info,
      backend: { isWebGPUBackend: true, parameters: { trackTimestamp: true } },
      domElement: { width: 800, height: 600 },
      samples: 4,
      getPixelRatio: () => 2,
      _pipelines: { caches: new Map([["a", 1]]) }
    });
    const terrain = new THREE.Mesh();
    terrain.userData.voxelChunk = "chunk";
    terrain.geometry.setIndirect(new THREE.IndirectStorageBufferAttribute(new Uint32Array(5), 1));
    const glass = new THREE.MeshBasicMaterial({ transparent: true });
    const birds = new THREE.InstancedMesh(new THREE.BoxGeometry(), glass, 4);
    const output = new THREE.Mesh();
    output.userData.frameOutput = true;
    const shadow = new THREE.Scene();
    shadow.overrideMaterial = Object.assign(new THREE.MeshBasicMaterial(), {
      isShadowPassMaterial: true
    });

    inspector.begin();
    inspector.beginRender("1:f9", new THREE.Scene(), new THREE.Camera(), new THREE.RenderTarget(400, 300));
    info.update(terrain, 6, 8);
    info.update(terrain, 6, 7);
    inspector.beginRender("2:f9", shadow, new THREE.Camera());
    info.update(terrain, 6, 2);
    info.update(birds, 6, 4);
    inspector.finishRender();
    info.update(birds, 6, 4);
    info.update(new THREE.BatchedMesh(1, 3), 6, 1);
    info.update(new THREE.Mesh(), 6, 1);
    inspector.finishRender();
    inspector.beginRender("3:f9", new THREE.Scene(), new THREE.Camera());
    info.update(output, 6, 1);
    inspector.finishRender();
    inspector.finish();
    inspector.dispose();

    const [main, light, quad] = frames[0].passes.map((pass) => pass.stats);
    assert.partialDeepStrictEqual(main, {
      backend: "WebGPU",
      gpuRequested: 1,
      gpuStatus: "disabled",
      pipelineCount: 1,
      frameDrawCalls: 9,
      unattributedDrawCalls: 1,
      drawCalls: 5,
      objects: 4,
      targetWidth: 400,
      width: 800,
      pixelRatio: 2,
      voxelVisibleChunks: 1,
      voxelDrawCalls: 2,
      voxelIndirectDraws: 2,
      instancedDrawCalls: 1,
      batchedDrawCalls: 1,
      batches: 1,
      otherDrawCalls: 1,
      transparentDrawCalls: 1,
      shadowDrawCalls: 0
    });
    assert.partialDeepStrictEqual(light, { shadowDrawCalls: 2, transparentDrawCalls: 0, targetWidth: 800 });
    assert.partialDeepStrictEqual(quad, { outputDrawCalls: 1, frame: 9 });
    assert.equal(info.update, original);
  });
});

describe("RenderPasses", () => {
  function setup(
    options: RenderPassesOptions = { timestamps: createTimestamps(false) }
  ) {
    const original = new THREE.InspectorBase();
    const renderer = { inspector: original };
    const passes = new RenderPasses(renderer as unknown as THREE.WebGPURenderer, options);

    return {
      original,
      renderer,
      passes,
      inspector(): PassInspector {
        assert.ok(renderer.inspector instanceof PassInspector);

        return renderer.inspector;
      }
    };
  }

  it("installs its inspector while retained and restores the previous one", () => {
    const { original, renderer, passes, inspector } = setup();
    const changes: boolean[] = [];
    passes.subscribeActive((active) => changes.push(active));
    const first = passes.retain();
    const second = passes.retain();
    inspector();

    first();
    first();
    assert.equal(passes.active, true);
    second();
    assert.equal(passes.active, false);
    assert.equal(renderer.inspector, original);
    assert.deepEqual(changes, [true, false]);
  });

  it("averages passes per frame over its window, costliest first", async() => {
    const timestamps = createTimestamps(true);
    const { passes, inspector } = setup({ window: 2, timestamps });
    passes.retain();
    for (let frame = 0; frame < 3; frame++) {
      timestamps.values.set(`1:f${frame}`, 1 + frame).set(`c:2:f${frame}`, 5);
      inspector().begin();
      inspector().beginRender(`1:f${frame}`, named(new THREE.Scene(), "Small"), new THREE.Camera());
      inspector().finishRender();
      inspector().beginCompute(`c:2:f${frame}`, { name: "Particles" } as THREE.ComputeNode);
      inspector().finishCompute();
      inspector().finish();
      await setImmediate();
    }

    assert.equal(passes.gpuTimed, true);
    assert.deepEqual(passes.timings().map(({ name, kind, count, gpu }) => [name, kind, count, gpu]), [
      ["Particles", "compute", 1, 5],
      ["Small", "render", 1, 2.5]
    ]);
  });

  it("adds nested pass spans while a capture records", () => {
    const { passes, inspector } = setup();
    const clock = { now: () => 10, epoch: () => 0 };
    const captures = new CaptureRecorder(new StatsRecorder({ performance: clock }), { clock });
    const release = recordPassSpans(passes, captures);
    assert.equal(passes.active, false);
    captures.start({ origin: 0 });
    renderFrame(inspector());
    const capture = captures.stop();

    assert.equal(passes.active, false);
    assert.deepEqual(capture.spans.map((span) => [span.name, span.track, span.args?.kind]), [
      ["Scene (Main)", "Passes", "render"],
      ["Shadow", "Passes", "render"]
    ]);
    release();
  });

  it("reads the timestamps of the renderer when its backend has them", async() => {
    const resolved: string[] = [];
    const timestamps = rendererTimestamps({
      resolveTimestampsAsync: async(type: string) => resolved.push(type),
      backend: {
        trackTimestamp: true,
        hasTimestampQuery: (uid: string) => uid === "1:f1",
        getTimestamp: () => 2
      }
    } as unknown as THREE.WebGPURenderer);
    await timestamps.resolve();

    assert.deepEqual(resolved, ["render", "compute"]);
    assert.equal(timestamps.tracksTimestamps, true);
    assert.deepEqual([timestamps.read("1:f1"), timestamps.read("2:f1")], [2, null]);
    const untracked = rendererTimestamps({ backend: {} } as THREE.WebGPURenderer);
    assert.deepEqual([untracked.tracksTimestamps, untracked.read("1:f1")], [false, null]);
  });
});
