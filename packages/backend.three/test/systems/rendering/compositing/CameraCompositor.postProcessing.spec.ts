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
import type { ThreeRenderComponent } from "../../../../src/rendering/ThreeRenderComponent.ts";
import type {
  PostProcessing,
  PostProcessingContext
} from "../../../../src/rendering/compositing/PostProcessing.ts";
import {
  createFrameSpy,
  createPipelineSpy,
  createRegionClearSpy,
  createRenderComponent,
  createRendererSpy,
  RIGHT_HALF
} from "../helpers.ts";

describe("Systems.Rendering.CameraCompositor post-processing", () => {
  const scene = new THREE.Scene();

  function setup(
    onPipelineRender?: () => void
  ) {
    const renderer = createRendererSpy();
    const pipelines: ReturnType<typeof createPipelineSpy>[] = [];
    const createPipeline = mock.fn((
      _renderer: THREE.WebGPURenderer,
      outputNode: THREE.Node
    ) => {
      const pipeline = createPipelineSpy(outputNode, onPipelineRender);
      pipelines.push(pipeline);

      return pipeline;
    });
    const frame = createFrameSpy();
    const compositor = new CameraCompositor(renderer as any, {
      createPipeline,
      frame,
      regionClear: createRegionClearSpy()
    });

    function render(
      components: ThreeRenderComponent[],
      scenePostProcessing: PostProcessing | null = null
    ) {
      for (const component of [...compositor.components]) {
        if (!components.includes(component)) {
          compositor.remove(component);
        }
      }
      for (const component of components) {
        compositor.add(component);
      }
      compositor.render(
        scene,
        new Systems.CanvasDimensions(800, 600),
        scenePostProcessing
      );
    }

    return {
      renderer,
      frame,
      compositor,
      pipelines,
      createPipeline,
      render
    };
  }

  test("should render a post-processed camera through its pipeline", () => {
    const { renderer, pipelines, render } = setup();
    const outputNode = new THREE.Node();
    const postProcessing = mock.fn((_context: PostProcessingContext) => outputNode);
    const component = createRenderComponent({ postProcessing });

    render([component]);

    assert.strictEqual(renderer.render.mock.callCount(), 0);
    assert.strictEqual(pipelines.length, 1);
    assert.strictEqual(pipelines[0].outputNode, outputNode);
    assert.strictEqual(pipelines[0].render.mock.callCount(), 1);

    const [context] = postProcessing.mock.calls[0].arguments;
    assert.strictEqual(context.renderer, renderer);
    assert.strictEqual(context.scene, scene);
    assert.strictEqual(context.camera, component.threeCamera);
  });

  test("should multisample the frame only when a camera renders directly", () => {
    const { frame, render } = setup();
    const processed = createRenderComponent({ postProcessing: () => new THREE.Node() });

    render([processed]);
    render([processed, createRenderComponent()]);

    assert.deepStrictEqual(
      frame.begin.mock.calls.map((call) => call.arguments[0]),
      [0, 4]
    );
  });

  test("should present the frame once, after the overlays", () => {
    const { frame, compositor, pipelines } = setup();
    const order: string[] = [];
    compositor.add(createRenderComponent({
      postProcessing: () => new THREE.Node()
    }));

    frame.present.mock.mockImplementation(() => order.push("present"));
    compositor.render(
      scene,
      new Systems.CanvasDimensions(800, 600),
      null,
      () => order.push("overlays")
    );

    assert.strictEqual(pipelines[0].render.mock.callCount(), 1);
    assert.deepStrictEqual(order, ["overlays", "present"]);
  });

  test("should keep the frame off the canvas when it must not be presented", () => {
    const { frame, compositor } = setup();
    const order: string[] = [];
    compositor.add(createRenderComponent());

    compositor.render(
      scene,
      new Systems.CanvasDimensions(800, 600),
      null,
      () => order.push("overlays"),
      () => {
        order.push("presents");

        return false;
      }
    );

    assert.deepStrictEqual(order, ["overlays", "presents"]);
    assert.strictEqual(frame.present.mock.callCount(), 0);
    assert.strictEqual(frame.discard.mock.callCount(), 1);
  });

  test("should render cameras without post-processing directly", () => {
    const { renderer, pipelines, render } = setup();
    const direct = createRenderComponent();

    render([
      createRenderComponent({ postProcessing: () => new THREE.Node() }),
      direct
    ]);

    assert.strictEqual(pipelines[0].render.mock.callCount(), 1);
    assert.deepStrictEqual(
      renderer.render.mock.calls.map((call) => call.arguments[1]),
      [direct.threeCamera]
    );
  });

  test("should render cameras without post-processing through the scene post-processing", () => {
    const { renderer, pipelines, render } = setup();
    const outputNode = new THREE.Node();
    const own = new THREE.Node();

    render([
      createRenderComponent(),
      createRenderComponent({ viewport: RIGHT_HALF, postProcessing: () => own })
    ], () => outputNode);

    assert.strictEqual(renderer.render.mock.callCount(), 0);
    assert.deepStrictEqual(
      pipelines.map((pipeline) => pipeline.outputNode),
      [outputNode, own]
    );
  });

  test("should render directly once the scene post-processing is cleared", () => {
    const { renderer, pipelines, render } = setup();
    const component = createRenderComponent();

    render([component], () => new THREE.Node());
    render([component]);

    assert.strictEqual(pipelines[0].dispose.mock.callCount(), 1);
    assert.strictEqual(renderer.render.mock.callCount(), 1);
  });

  test("should set the camera viewport before the pipeline draws", () => {
    let viewportAtDraw: unknown[] | undefined;
    const { renderer, render } = setup(() => {
      const call = renderer.setViewport.mock.calls.at(-1);
      assert.ok(call);
      viewportAtDraw = call.arguments;
    });

    render([
      createRenderComponent({
        viewport: { x: 0.5, y: 0, width: 0.5, height: 1 },
        postProcessing: () => new THREE.Node()
      })
    ]);

    assert.deepStrictEqual(viewportAtDraw, [400, 0, 400, 600]);
  });

  test("should reuse the pipeline across frames", () => {
    const { pipelines, createPipeline, render } = setup();
    const component = createRenderComponent({
      postProcessing: () => new THREE.Node()
    });

    render([component]);
    render([component]);

    assert.strictEqual(createPipeline.mock.callCount(), 1);
    assert.strictEqual(pipelines[0].render.mock.callCount(), 2);
  });

  test("should rebuild the pipeline when the post-processing changes", () => {
    const { pipelines, render } = setup();
    const component = createRenderComponent({
      postProcessing: () => new THREE.Node()
    });

    render([component]);
    component.postProcessing = () => new THREE.Node();
    render([component]);

    assert.strictEqual(pipelines.length, 2);
    assert.strictEqual(pipelines[0].dispose.mock.callCount(), 1);
    assert.strictEqual(pipelines[1].render.mock.callCount(), 1);
  });

  test("should rebuild the pipeline when the three.js camera changes", () => {
    const { pipelines, render } = setup();
    const component = createRenderComponent({
      postProcessing: () => new THREE.Node()
    });

    render([component]);
    component.threeCamera = new THREE.OrthographicCamera();
    render([component]);

    assert.strictEqual(pipelines.length, 2);
    assert.strictEqual(pipelines[0].dispose.mock.callCount(), 1);
  });

  test("should fall back to a direct render once post-processing is cleared", () => {
    const { renderer, pipelines, render } = setup();
    const component = createRenderComponent({
      postProcessing: () => new THREE.Node()
    });

    render([component]);
    component.postProcessing = null;
    render([component]);

    assert.strictEqual(pipelines[0].dispose.mock.callCount(), 1);
    assert.strictEqual(renderer.render.mock.callCount(), 1);
  });

  test("should dispose the pipeline of a removed camera", () => {
    const { pipelines, render } = setup();
    const component = createRenderComponent({
      postProcessing: () => new THREE.Node()
    });

    render([component]);
    render([]);

    assert.strictEqual(pipelines[0].dispose.mock.callCount(), 1);
  });

  test("should dispose every pipeline with the compositor", () => {
    const { compositor, pipelines, render } = setup();

    render([
      createRenderComponent({ postProcessing: () => new THREE.Node() }),
      createRenderComponent({ viewport: RIGHT_HALF, postProcessing: () => new THREE.Node() })
    ]);
    compositor.dispose();

    assert.deepStrictEqual(
      pipelines.map((pipeline) => pipeline.dispose.mock.callCount()),
      [1, 1]
    );
  });
});
