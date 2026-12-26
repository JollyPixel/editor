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
import type {
  PostProcessing,
  PostProcessingContext
} from "../../../../src/rendering/compositing/PostProcessing.ts";
import {
  createRenderComponent,
  createRendererSpy,
  RIGHT_HALF
} from "../helpers.ts";

// CONSTANTS
const kCanvas = new Systems.CanvasDimensions(800, 600);

function setup(
  background: THREE.Color | null = null
) {
  const log: string[] = [];
  const scene = new THREE.Scene();
  scene.background = background;
  const renderer = createRendererSpy();
  const backgrounds: unknown[] = [];
  renderer.render.mock.mockImplementation(() => {
    backgrounds.push(scene.backgroundNode ?? scene.background);
  });
  renderer.clearDepth.mock.mockImplementation(() => void log.push("clear depth"));
  const pipelines: { outputNode: THREE.Node; dispose: ReturnType<typeof mock.fn>; }[] = [];
  const frame = {
    begin: mock.fn((_samples: number) => void 0),
    present: () => log.push("present"),
    discard: () => log.push("discard"),
    dispose: mock.fn()
  };
  const regionClear = {
    draw: mock.fn((_color: THREE.Color | null) => void 0),
    dispose: mock.fn()
  };
  const onCovered = mock.fn((_covered: CoveredCamera) => void 0);
  const compositor = new CameraCompositor(renderer as any, {
    frame,
    regionClear,
    onCovered,
    createPipeline: (_renderer, outputNode) => {
      const pipeline = {
        outputNode,
        render: () => log.push(`pipeline ${pipelines.indexOf(pipeline)}`),
        dispose: mock.fn()
      };
      pipelines.push(pipeline);

      return pipeline;
    }
  });

  return {
    scene,
    renderer,
    backgrounds,
    pipelines,
    frame,
    regionClear,
    onCovered,
    compositor,
    log,
    render(
      components: ThreeRenderComponent[],
      scenePostProcessing: PostProcessing | null = null
    ): THREE.Camera[] {
      for (const component of [...compositor.components]) {
        compositor.remove(component);
      }
      for (const component of components) {
        compositor.add(component);
      }
      renderer.render.mock.resetCalls();
      compositor.render(scene, kCanvas, scenePostProcessing);

      return renderer.render.mock.calls.map((call) => call.arguments[1]);
    }
  };
}

function postProcessed(
  viewport: Systems.RenderViewport | null = null
) {
  return createRenderComponent({ viewport, postProcessing: () => new THREE.Node() });
}

describe("Systems.Rendering.CameraCompositor", () => {
  test("should render the cameras by ascending depth, ties in insertion order", () => {
    const { compositor, renderer, render } = setup();
    const last = createRenderComponent({ depth: 1 });
    const first = createRenderComponent();
    const second = createRenderComponent();

    assert.deepStrictEqual(
      render([last, first, second, first]),
      [first.threeCamera, second.threeCamera, last.threeCamera]
    );
    assert.strictEqual(renderer.clear.mock.callCount(), 1);
    assert.strictEqual(renderer.setScissor.mock.callCount(), 0);
    assert.deepStrictEqual(first.prepareRender.mock.calls[0].arguments, [kCanvas]);

    first.depth = 2;
    renderer.render.mock.resetCalls();
    compositor.render(new THREE.Scene(), kCanvas, null);
    assert.deepStrictEqual(
      renderer.render.mock.calls.map((call) => call.arguments[1]),
      [second.threeCamera, last.threeCamera, first.threeCamera]
    );
  });

  test("should scissor and erase only the region of a camera that has a viewport", () => {
    const color = new THREE.Color(0x102030);
    for (const background of [color, null]) {
      const { renderer, regionClear, backgrounds, scene, render } = setup(background);
      render([createRenderComponent(), createRenderComponent({ viewport: RIGHT_HALF })]);

      assert.strictEqual(renderer.clear.mock.callCount(), 1);
      assert.deepStrictEqual(
        renderer.setScissor.mock.calls.map((call) => call.arguments),
        [[400, 0, 400, 600]]
      );
      assert.deepStrictEqual(
        renderer.setScissorTest.mock.calls.map((call) => call.arguments[0]),
        [false, false, true, false]
      );
      assert.deepStrictEqual(
        renderer.setViewport.mock.calls.at(-1)?.arguments,
        [0, 0, 800, 600],
        "the full canvas viewport must be restored at the end of the frame"
      );
      assert.deepStrictEqual(regionClear.draw.mock.calls.map((call) => call.arguments), [[background]]);
      assert.deepStrictEqual(backgrounds, [background, null]);
      assert.strictEqual(scene.background, background);
    }
  });

  test("should draw an overlay camera without the background, over a cleared depth", () => {
    const background = new THREE.Color(0x102030);
    const { backgrounds, scene, log, render } = setup(background);
    const backgroundNode = new THREE.Node();
    scene.backgroundNode = backgroundNode;
    render([createRenderComponent(), createRenderComponent({ overlay: true })]);

    assert.deepStrictEqual(backgrounds, [backgroundNode, null]);
    assert.strictEqual(scene.background, background);
    assert.strictEqual(scene.backgroundNode, backgroundNode);
    assert.deepStrictEqual(log, ["clear depth", "present"]);
  });

  test("should present the frame once after the overlays, unless it must be held", () => {
    for (const presents of [true, false]) {
      const { compositor, scene, log } = setup();
      compositor.add(postProcessed());
      compositor.render(scene, kCanvas, null, () => log.push("overlays"), () => presents);

      assert.deepStrictEqual(
        log,
        ["pipeline 0", "clear depth", "overlays", presents ? "present" : "discard"]
      );
    }
  });

  test("should dispose what it owns, not the renderer it borrows", () => {
    const { compositor, renderer, frame, regionClear, pipelines, render } = setup();
    render([postProcessed(), postProcessed(RIGHT_HALF)]);
    compositor.dispose();

    assert.strictEqual(renderer.dispose.mock.callCount(), 0);
    assert.deepStrictEqual(
      [frame, regionClear, ...pipelines].map(({ dispose }) => dispose.mock.callCount()),
      [1, 1, 1, 1]
    );
  });
});

describe("Systems.Rendering.CameraCompositor covered cameras", () => {
  test("should prepare a covered camera without drawing it, and report it once", () => {
    const { onCovered, render } = setup(new THREE.Color(0x000000));
    const first = createRenderComponent();
    const second = createRenderComponent();

    assert.deepStrictEqual(render([first, second]), [second.threeCamera]);
    assert.deepStrictEqual(render([first, second]), [second.threeCamera]);
    assert.strictEqual(first.prepareRender.mock.callCount(), 2);
    assert.deepStrictEqual(
      onCovered.mock.calls.map((call) => call.arguments),
      [[{ camera: first, by: second }]]
    );
    assert.deepStrictEqual(render([first]), [first.threeCamera]);
  });

  test("should multisample the frame only when a camera renders directly", () => {
    const { frame, render } = setup();
    const direct = createRenderComponent();
    const processed = postProcessed();

    assert.deepStrictEqual(render([processed]), []);
    assert.deepStrictEqual(render([direct, processed]), []);
    assert.deepStrictEqual(render([processed, direct]), [direct.threeCamera]);
    render([]);
    assert.deepStrictEqual(frame.begin.mock.calls.map((call) => call.arguments[0]), [0, 0, 4, 4]);
  });
});

describe("Systems.Rendering.CameraCompositor post-processing", () => {
  test("should render a post-processed camera through its pipeline, inside its viewport", () => {
    const { renderer, scene, pipelines, log, render } = setup();
    const outputNode = new THREE.Node();
    const postProcessing = mock.fn((_context: PostProcessingContext) => outputNode);
    const component = createRenderComponent({ viewport: RIGHT_HALF, postProcessing });

    assert.deepStrictEqual(render([component]), []);
    assert.deepStrictEqual(pipelines.map((pipeline) => pipeline.outputNode), [outputNode]);
    assert.deepStrictEqual(log, ["pipeline 0", "clear depth", "present"]);
    assert.deepStrictEqual(renderer.setViewport.mock.calls[1].arguments, [400, 0, 400, 600]);
    const [context] = postProcessing.mock.calls[0].arguments;
    assert.strictEqual(context.renderer, renderer);
    assert.strictEqual(context.scene, scene);
    assert.strictEqual(context.camera, component.threeCamera);
  });

  test("should render cameras without post-processing through the one of the scene", () => {
    const { pipelines, render } = setup();
    const outputNode = new THREE.Node();
    const own = new THREE.Node();
    const component = createRenderComponent();

    assert.deepStrictEqual(render([
      component,
      createRenderComponent({ viewport: RIGHT_HALF, postProcessing: () => own })
    ], () => outputNode), []);
    assert.deepStrictEqual(pipelines.map((pipeline) => pipeline.outputNode), [outputNode, own]);
    assert.deepStrictEqual(render([component]), [component.threeCamera]);
    assert.strictEqual(pipelines[0].dispose.mock.callCount(), 1);
  });

  test("should reuse the pipeline until the post-processing or the camera changes", () => {
    const { pipelines, log, render } = setup();
    const component: ReturnType<typeof createRenderComponent> = postProcessed();
    function disposed(): number[] {
      return pipelines.map(({ dispose }) => dispose.mock.callCount());
    }
    render([component]);
    render([component]);
    assert.deepStrictEqual(disposed(), [0]);

    component.postProcessing = () => new THREE.Node();
    render([component]);
    assert.deepStrictEqual(disposed(), [1, 0]);

    component.threeCamera = new THREE.OrthographicCamera();
    render([component]);
    assert.deepStrictEqual(disposed(), [1, 1, 0]);
    assert.deepStrictEqual(
      log.filter((entry) => entry.startsWith("pipeline")),
      ["pipeline 0", "pipeline 0", "pipeline 1", "pipeline 2"]
    );

    component.postProcessing = null;
    assert.deepStrictEqual(render([component]), [component.threeCamera]);
    assert.deepStrictEqual(disposed(), [1, 1, 1]);

    render([postProcessed()]);
    render([]);
    assert.deepStrictEqual(disposed(), [1, 1, 1, 1]);
  });
});
