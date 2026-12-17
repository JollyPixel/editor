// Import Node.js Dependencies
import {
  describe,
  test,
  mock
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { CameraCompositor } from "../../../../src/rendering/compositing/CameraCompositor.ts";
import type { CoveredCamera } from "../../../../src/rendering/compositing/CameraCovers.ts";
import type { ThreeRenderComponent } from "../../../../src/rendering/ThreeRenderComponent.ts";
import {
  createFrameSpy,
  createPipelineSpy,
  createRegionClearSpy,
  createRenderComponent,
  createRendererSpy
} from "../helpers.ts";

describe("Systems.Rendering.CameraCompositor covered cameras", () => {
  const canvas = new Systems.CanvasDimensions(800, 600);

  function setup(
    components: ThreeRenderComponent[],
    background: THREE.Color | null = new THREE.Color(0x000000)
  ) {
    const renderer = createRendererSpy();
    const frame = createFrameSpy();
    const onCovered = mock.fn((_covered: CoveredCamera) => void 0);
    const compositor = new CameraCompositor(renderer as any, {
      frame,
      regionClear: createRegionClearSpy(),
      onCovered,
      createPipeline: (_renderer, outputNode) => createPipelineSpy(outputNode)
    });
    for (const component of components) {
      compositor.add(component);
    }
    const coveredScene = new THREE.Scene();
    coveredScene.background = background;

    return {
      compositor,
      frame,
      onCovered,
      draw(): THREE.Camera[] {
        renderer.render.mock.resetCalls();
        compositor.render(coveredScene, canvas, null);

        return renderer.render.mock.calls.map((call) => call.arguments[1]);
      }
    };
  }

  test("should draw only the last fullscreen camera of a scene with a background", () => {
    const first = createRenderComponent();
    const second = createRenderComponent();
    const { draw } = setup([first, second]);

    assert.deepStrictEqual(draw(), [second.threeCamera]);
  });

  test("should skip a camera under a post-processed one, without multisampling the frame", () => {
    const { draw, frame } = setup([
      createRenderComponent(),
      createRenderComponent({ postProcessing: () => new THREE.Node() })
    ], null);

    assert.deepStrictEqual(draw(), []);
    assert.deepStrictEqual(frame.begin.mock.calls[0].arguments, [0]);
  });

  test("should still prepare a covered camera", () => {
    const covered = createRenderComponent();
    const { draw } = setup([covered, createRenderComponent()]);

    draw();

    assert.deepStrictEqual(
      covered.prepareRender.mock.calls.map((call) => call.arguments),
      [[canvas]]
    );
  });

  test("should draw a camera again once nothing covers it", () => {
    const first = createRenderComponent();
    const second = createRenderComponent();
    const { compositor, draw } = setup([first, second]);

    draw();
    compositor.remove(second);

    assert.deepStrictEqual(draw(), [first.threeCamera]);
  });

  test("should report once a camera covered on its first frame", () => {
    const first = createRenderComponent();
    const second = createRenderComponent();
    const { draw, onCovered } = setup([first, second]);

    draw();
    draw();

    assert.deepStrictEqual(
      onCovered.mock.calls.map((call) => call.arguments),
      [[{ camera: first, by: second }]]
    );
  });
});
