// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { Systems } from "@jolly-pixel/ecs";
import { type ThreeRenderComponent } from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import { ViewportRenderer } from "#src/scene/ViewportRenderer.ts";

describe("ViewportRenderer", () => {
  test("takes the place of a rendering camera, and places it before the pre-draw steps", () => {
    const calls: string[] = [];
    const camera: ThreeRenderComponent = {
      label: "camera",
      threeCamera: new THREE.PerspectiveCamera(),
      depth: 3,
      overlay: true,
      viewport: null,
      prepareRender: () => calls.push("camera")
    };
    const renderComponents: ThreeRenderComponent[] = [];
    const renderer = {
      renderComponents,
      addRenderComponent: (component: ThreeRenderComponent) => renderComponents.push(component),
      removeRenderComponent: () => renderComponents.pop()
    };
    const viewport = new ViewportRenderer(camera);
    viewport.addPreDrawStep(() => calls.push("outlines"));

    assert.throws(() => viewport.replaceCamera(renderer), /must render before/);
    assert.equal(renderComponents.length, 0);

    renderComponents.push(camera);
    viewport.replaceCamera(renderer);
    viewport.prepareRender(new Systems.CanvasDimensions(800, 600));

    assert.deepEqual(renderComponents, [viewport]);
    assert.deepEqual([viewport.depth, viewport.overlay, viewport.label], [3, true, "camera"]);
    assert.equal(viewport.threeCamera, camera.threeCamera);
    assert.deepEqual(calls, ["camera", "outlines"]);
  });
});
