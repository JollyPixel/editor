// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { MeshHighlight, SilhouetteRenderer } from "#src/index.ts";
import { RecordingRenderer, createMesh } from "./helpers.ts";

test("a silhouette shares one mask across parts and follows geometry replacements", () => {
  const renderer = new RecordingRenderer();
  const scene = new THREE.Scene();
  const model = new THREE.Group();
  scene.add(model);
  const highlight = new MeshHighlight({
    renderer: renderer as unknown as THREE.WebGPURenderer,
    scene,
    camera: new THREE.PerspectiveCamera(),
    rendererFactory: (context) => new SilhouetteRenderer(context)
  });
  highlight.register("model", model, { technique: "silhouette" });
  highlight.select("model");
  highlight.render();
  assert.equal(renderer.draws.length, 0);

  const first = createMesh();
  const second = createMesh();
  model.add(first, second);
  highlight.render();
  const [a, b] = renderer.draws;
  assert.equal(a.object, first);
  assert.equal(b.object, second);
  assert.ok(a.target?.depthTexture);
  assert.equal(a.target, b.target);
  assert.equal(renderer.getRenderTarget(), null);
  assert.ok(renderer.autoClear);

  const baked = createMesh();
  model.clear().add(baked);
  highlight.render();
  assert.equal(renderer.draws[2].object, baked);
  highlight.select(null);
  highlight.render();
  assert.equal(renderer.draws.length, 3);
  highlight.dispose();
});
