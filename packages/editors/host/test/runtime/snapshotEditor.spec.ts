// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  Runtime,
  ThreeRenderComponent
} from "@jolly-pixel/backend.three";
import { Systems } from "@jolly-pixel/ecs";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { fitImageSize } from "#src/runtime/captureImage.ts";
import {
  editorCamera,
  snapshotEditor
} from "#src/runtime/snapshotEditor.ts";

function component(
  depth: number,
  viewport: Systems.Viewport | null = null
): ThreeRenderComponent {
  return {
    label: String(depth),
    depth,
    overlay: false,
    viewport,
    threeCamera: new THREE.PerspectiveCamera(),
    prepareRender: () => undefined
  };
}

test("snapshotEditor refuses an editor off screen or without a camera", async() => {
  for (const [running, reason] of [
    [false, /not on screen/],
    [true, /no camera/]
  ] as const) {
    await assert.rejects(snapshotEditor({
      loop: { running },
      nextFrame: async() => undefined,
      renderer: { renderComponents: [] }
    } as unknown as Runtime, { size: 64, timeoutMs: 1_000 }), reason);
  }
});

test("editorCamera picks the first-drawn full-canvas camera, else the first-drawn one", () => {
  const corner = new Systems.Viewport({ x: 0, y: 0, width: 0.5, height: 0.5 });
  const [main, left] = [component(0), component(0, corner)];

  assert.equal(editorCamera([component(-1, corner), component(2), main]), main.threeCamera);
  assert.equal(editorCamera([component(1, corner), left]), left.threeCamera);
});

test("fitImageSize gives the long side the edge, and bounds extreme or broken aspects", () => {
  for (const [aspect, edge, width, height] of [
    [16 / 9, 1024, 1024, 576],
    [0.5, 512, 256, 512],
    [1, 300.4, 300, 300],
    [100, 400, 400, 100],
    [Number.NaN, 400, 400, 400],
    [0, 400, 400, 400]
  ]) {
    assert.deepEqual(fitImageSize(aspect, edge), { width, height }, String(aspect));
  }
});
