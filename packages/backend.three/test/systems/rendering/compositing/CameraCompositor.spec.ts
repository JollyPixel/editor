// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  CameraCompositor
} from "../../../../src/rendering/compositing/CameraCompositor.ts";
import type { ThreeRenderComponent } from "../../../../src/rendering/ThreeRenderComponent.ts";
import {
  createFrameSpy,
  createRegionClearSpy,
  createRenderComponent,
  createRendererSpy,
  RIGHT_HALF
} from "../helpers.ts";

describe("Systems.Rendering.CameraCompositor", () => {
  const scene = new THREE.Scene();
  const canvas = new Systems.CanvasDimensions(800, 600);

  function render(
    components: ThreeRenderComponent[]
  ) {
    const renderer = createRendererSpy();
    const compositor = new CameraCompositor(renderer as any, {
      frame: createFrameSpy(),
      regionClear: createRegionClearSpy()
    });
    for (const component of components) {
      compositor.add(component);
    }

    compositor.render(scene, canvas, null);

    return renderer;
  }

  test("should render the cameras by ascending depth, ties in insertion order", () => {
    const overlay = createRenderComponent({ depth: 1 });
    const first = createRenderComponent();
    const second = createRenderComponent();

    const renderer = render([overlay, first, second]);

    assert.deepStrictEqual(
      renderer.render.mock.calls.map((call) => call.arguments[1]),
      [first.threeCamera, second.threeCamera, overlay.threeCamera]
    );
  });

  test("should follow a depth changed after the camera was added", () => {
    const renderer = createRendererSpy();
    const compositor = new CameraCompositor(renderer as any, {
      frame: createFrameSpy()
    });
    const first = createRenderComponent();
    const second = createRenderComponent();
    compositor.add(first);
    compositor.add(second);

    first.depth = 2;
    compositor.render(scene, canvas, null);

    assert.deepStrictEqual(
      renderer.render.mock.calls.map((call) => call.arguments[1]),
      [second.threeCamera, first.threeCamera]
    );
  });

  test("should prepare every component with the canvas size", () => {
    const component = createRenderComponent();

    render([component]);

    assert.strictEqual(component.prepareRender.mock.callCount(), 1);
    assert.deepStrictEqual(
      component.prepareRender.mock.calls[0].arguments,
      [canvas]
    );
  });

  test("should clear once for the whole frame when no camera has a viewport", () => {
    const renderer = render([createRenderComponent(), createRenderComponent()]);

    assert.strictEqual(renderer.clear.mock.callCount(), 1);
    assert.strictEqual(renderer.setScissor.mock.callCount(), 0);
  });

  test("should scissor only the cameras that have a viewport", () => {
    const renderer = render([
      createRenderComponent(),
      createRenderComponent({
        viewport: { x: 0, y: 0, width: 0.5, height: 1 }
      })
    ]);

    assert.strictEqual(renderer.clear.mock.callCount(), 1);
    assert.deepStrictEqual(
      renderer.setScissor.mock.calls.map((scissor) => scissor.arguments),
      [[0, 0, 400, 600]]
    );
    assert.deepStrictEqual(
      renderer.setScissorTest.mock.calls.map((scissorTest) => scissorTest.arguments[0]),
      [false, false, true, false]
    );
    const call = renderer.setViewport.mock.calls.at(-1);
    assert.ok(call);
    assert.deepStrictEqual(
      call.arguments,
      [0, 0, 800, 600],
      "the full canvas viewport must be restored at the end of the frame"
    );
  });

  test("should erase only the region of a camera that has a viewport", () => {
    const regionClear = createRegionClearSpy();
    const compositor = new CameraCompositor(createRendererSpy() as any, {
      frame: createFrameSpy(),
      regionClear
    });
    compositor.add(createRenderComponent());
    compositor.add(createRenderComponent({ depth: 1, viewport: RIGHT_HALF }));

    compositor.render(scene, canvas, null);

    assert.strictEqual(regionClear.draw.mock.callCount(), 1);
  });

  test("should not dispose the renderer it borrows", () => {
    const renderer = createRendererSpy();

    new CameraCompositor(renderer as any, {
      frame: createFrameSpy()
    }).dispose();

    assert.strictEqual(renderer.dispose.mock.callCount(), 0);
  });
});
