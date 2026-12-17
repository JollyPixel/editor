// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { ThreeRenderComponent } from "@jolly-pixel/backend.three";
import { Systems } from "@jolly-pixel/ecs";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { fitImageSize } from "#src/runtime/captureImage.ts";
import { editorCamera } from "#src/runtime/snapshotEditor.ts";

function component(
  name: string,
  depth: number,
  viewport: Systems.Viewport | null = null
): ThreeRenderComponent {
  const threeCamera = new THREE.PerspectiveCamera();
  threeCamera.name = name;

  return {
    label: name,
    depth,
    overlay: false,
    viewport,
    threeCamera,
    prepareRender: () => undefined
  };
}

describe("editorCamera", () => {
  test("picks the first-drawn full-canvas camera, else the first-drawn one", () => {
    const corner = new Systems.Viewport({ x: 0, y: 0, width: 0.5, height: 0.5 });

    assert.equal(editorCamera([
      component("inset", -1, corner),
      component("overlay", 2),
      component("main", 0)
    ])?.name, "main");
    assert.equal(editorCamera([
      component("right", 1, corner),
      component("left", 0, corner)
    ])?.name, "left");
    assert.equal(editorCamera([]), null);
  });
});

describe("fitImageSize", () => {
  test("gives the long side the edge and keeps the aspect", () => {
    assert.deepEqual(fitImageSize(16 / 9, 1024), { width: 1024, height: 576 });
    assert.deepEqual(fitImageSize(0.5, 512), { width: 256, height: 512 });
    assert.deepEqual(fitImageSize(1, 300.4), { width: 300, height: 300 });
  });

  test("bounds extreme or broken aspects", () => {
    assert.deepEqual(fitImageSize(100, 400), { width: 400, height: 100 });
    assert.deepEqual(fitImageSize(Number.NaN, 400), { width: 400, height: 400 });
    assert.deepEqual(fitImageSize(0, 400), { width: 400, height: 400 });
  });
});
