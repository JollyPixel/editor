// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  createInspector,
  createTimedInspector,
  renderFrame
} from "../../helpers/passes/passInspector.ts";

describe("PassInspector", () => {
  it("times nested passes on the CPU, reporting each at once without GPU timing", () => {
    const { frames, inspector } = createInspector();
    renderFrame(inspector);

    assert.deepEqual(frames, [{
      passes: [
        { name: "Scene (Main)", kind: "render", start: 0, duration: 3, selfTime: 2, gpu: null },
        { name: "Shadow", kind: "render", start: 1, duration: 1, selfTime: 1, gpu: null }
      ]
    }]);
  });

  it("waits for the GPU times of a frame, never timing a nested pass in its parent", async() => {
    const { frames, backend, inspector } = createTimedInspector();
    renderFrame(inspector);
    await setImmediate();
    assert.equal(frames.length, 0);
    assert.equal(backend.active.size, 0);

    const [beforeShadow, shadow, afterShadow] = backend.readbacks;
    beforeShadow.resolve({ delta: 0 });
    shadow.resolve({ delta: 0.5 });
    afterShadow.resolve({ delta: 1.5 });
    await setImmediate();
    assert.equal(frames.length, 1);
    assert.deepEqual(frames[0].passes.map((pass) => pass.gpu), [1.5, 0.5]);
  });

  it("reports a frame once without GPU times after eight newer ones, or a failed readback", async() => {
    const { frames, backend, inspector } = createTimedInspector();
    for (let frame = 0; frame < 9; frame++) {
      renderFrame(inspector, frame);
    }
    assert.equal(frames.length, 1);
    assert.equal(frames[0].passes[0].gpu, null);

    const [first, ...others] = backend.readbacks;
    first.reject(new Error("device lost"));
    for (const readback of others) {
      readback.resolve(null);
    }
    await setImmediate();
    assert.equal(frames.length, 9);
    assert.ok(frames.every((frame) => frame.passes.every((pass) => pass.gpu === null)));
  });

  it("ends the timers of a frame left open on dispose", () => {
    const { backend, inspector } = createTimedInspector();
    inspector.begin();
    inspector.beginRender("1:f0", new THREE.Scene(), new THREE.Camera());
    assert.equal(backend.active.size, 1);

    inspector.dispose();
    assert.equal(backend.active.size, 0);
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
    const { frames, inspector } = createInspector({
      info,
      backend: { isWebGPUBackend: true },
      domElement: { width: 800, height: 600 },
      samples: 4,
      getPixelRatio: () => 2,
      _pipelines: { caches: new Map([["a", 1]]) }
    }, true);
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
