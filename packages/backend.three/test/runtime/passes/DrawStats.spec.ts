// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  PassInspector,
  type RenderPassFrame
} from "../../../src/runtime/passes/PassInspector.ts";

function camera(
  name = ""
): THREE.Camera {
  const result = new THREE.PerspectiveCamera();
  result.name = name;

  return result;
}

describe("DrawStats", () => {
  it("counts each submission in its innermost pass and restores the counter", () => {
    const info = {
      frame: 9,
      render: { drawCalls: 1 },
      update(
        _object: THREE.Object3D,
        _count: number,
        _instances: number
      ) {
        this.render.drawCalls++;
      }
    };
    const original = info.update;
    const source = {
      info,
      backend: { isWebGPUBackend: true },
      domElement: {
        width: 800,
        height: 600
      },
      samples: 4,
      getPixelRatio: () => 2
    };

    const frames: RenderPassFrame[] = [];
    const inspector = new PassInspector(
      {
        tracksTimestamps: false,
        resolve: () => Promise.resolve(),
        read: () => null
      },
      (frame) => frames.push(frame),
      undefined,
      source as unknown as THREE.WebGPURenderer
    );

    const terrain = new THREE.Mesh();
    terrain.userData.voxelChunk = "chunk";
    terrain.geometry.setIndirect(new THREE.IndirectStorageBufferAttribute(new Uint32Array(5), 1));

    const birds = new THREE.InstancedMesh(
      new THREE.BoxGeometry(),
      new THREE.MeshBasicMaterial({ transparent: true }),
      4
    );

    const output = new THREE.Mesh();
    output.userData.frameOutput = true;

    inspector.begin();
    inspector.beginRender("1:f9", new THREE.Scene(), camera("Main"), new THREE.RenderTarget(400, 300));
    info.update(terrain, 6, 8);
    info.update(terrain, 6, 7);

    const shadow = new THREE.Scene();
    shadow.overrideMaterial = Object.assign(new THREE.MeshBasicMaterial(), {
      isShadowPassMaterial: true
    });
    inspector.beginRender("2:f9", shadow, camera("Light"));
    info.update(terrain, 6, 2);
    inspector.finishRender();

    info.update(birds, 6, 4);
    inspector.finishRender();

    inspector.beginRender("3:f9", new THREE.Scene(), camera());
    info.update(output, 6, 1);
    inspector.finishRender();
    inspector.finish();
    inspector.dispose();

    const [main, light, quad] = frames[0].passes.map((pass) => pass.stats);

    assert.equal(main?.frameDrawCalls, 6);
    assert.equal(main?.unattributedDrawCalls, 1);
    assert.equal(main?.drawCalls, 3);
    assert.equal(main?.targetWidth, 400);
    assert.equal(main?.pixelRatio, 2);
    assert.equal(main?.voxelVisibleChunks, 1);
    assert.equal(main?.voxelIndirectDraws, 2);
    assert.equal(main?.instancedDrawCalls, 1);
    assert.equal(main?.transparentDrawCalls, 1);
    assert.equal(light?.shadowDrawCalls, 1);
    assert.equal(quad?.outputDrawCalls, 1);
    assert.equal(quad?.frame, 9);
    assert.equal(info.update, original);
  });
});
