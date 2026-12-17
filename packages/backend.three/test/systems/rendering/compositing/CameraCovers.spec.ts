// Import Node.js Dependencies
import {
  describe,
  test,
  mock
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { color } from "three/tsl";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  CameraCovers,
  type CoveredCamera
} from "../../../../src/rendering/compositing/CameraCovers.ts";
import { CameraPass } from "../../../../src/rendering/compositing/CameraPass.ts";
import type { PostProcessing } from "../../../../src/rendering/compositing/PostProcessing.ts";
import {
  createRenderComponent,
  LEFT_HALF,
  type RenderComponentStubOptions,
  RIGHT_HALF
} from "../helpers.ts";

describe("Systems.Rendering.CameraCovers", () => {
  const minimap = { x: 0.7, y: 0.7, width: 0.3, height: 0.3 };
  const withBackground = createScene(new THREE.Color(0x000000));
  const withoutBackground = createScene(null);

  function createScene(
    background: THREE.Color | null
  ): THREE.Scene {
    const scene = new THREE.Scene();
    scene.background = background;

    return scene;
  }

  function createPostProcessing(): PostProcessing {
    return () => new THREE.Node();
  }

  function coveredIndexes(
    scene: THREE.Scene,
    cameras: RenderComponentStubOptions[],
    postProcessing: PostProcessing | null = null
  ): number[] {
    const frame = {
      scene,
      canvas: new Systems.CanvasDimensions(800, 600),
      postProcessing
    };
    const passes = cameras.map(
      (options) => new CameraPass(createRenderComponent(options), frame)
    );
    const covers = new CameraCovers(() => void 0).find(passes);

    return [...covers.keys()]
      .map((pass) => passes.indexOf(pass))
      .sort();
  }

  test("should cover every camera before the last fullscreen one over a background", () => {
    assert.deepStrictEqual(coveredIndexes(withBackground, [{}, {}, {}]), [0, 1]);
  });

  test("should treat a background node as a background", () => {
    const scene = createScene(null);
    scene.backgroundNode = color(0x000000);

    assert.deepStrictEqual(coveredIndexes(scene, [{}, {}]), [0]);
  });

  test("should layer fullscreen cameras when the scene has no background", () => {
    assert.deepStrictEqual(coveredIndexes(withoutBackground, [{}, {}]), []);
  });

  test("should keep layering fullscreen cameras once another one has a viewport", () => {
    assert.deepStrictEqual(
      coveredIndexes(withoutBackground, [{}, {}, { viewport: minimap }]),
      []
    );
  });

  test("should keep a camera under an overlay", () => {
    assert.deepStrictEqual(
      coveredIndexes(withBackground, [{}, { overlay: true }]),
      []
    );
  });

  test("should keep a camera under an overlay when the scene is post-processed", () => {
    assert.deepStrictEqual(
      coveredIndexes(withBackground, [{}, { overlay: true }], createPostProcessing()),
      []
    );
  });

  test("should cover a camera under a post-processed one", () => {
    assert.deepStrictEqual(
      coveredIndexes(withoutBackground, [
        {},
        { postProcessing: createPostProcessing() }
      ]),
      [0]
    );
  });

  test("should keep both halves of a split screen", () => {
    assert.deepStrictEqual(
      coveredIndexes(withBackground, [
        { viewport: LEFT_HALF },
        { viewport: RIGHT_HALF }
      ]),
      []
    );
  });

  test("should keep a fullscreen camera under a smaller one", () => {
    assert.deepStrictEqual(
      coveredIndexes(withBackground, [{}, { viewport: minimap }]),
      []
    );
  });

  test("should cover a viewport that lies inside a later one", () => {
    assert.deepStrictEqual(
      coveredIndexes(withoutBackground, [
        { viewport: { x: 0.6, y: 0.2, width: 0.2, height: 0.2 } },
        { viewport: LEFT_HALF },
        { viewport: RIGHT_HALF }
      ]),
      [0]
    );
  });

  test("should report a covered camera once, unless it was drawn before", () => {
    const onCovered = mock.fn((_covered: CoveredCamera) => void 0);
    const covers = new CameraCovers(onCovered);
    const first = createRenderComponent();
    const second = createRenderComponent();
    const cutscene = createRenderComponent();
    const frame = {
      scene: withBackground,
      canvas: new Systems.CanvasDimensions(800, 600),
      postProcessing: null
    };

    for (const components of [
      [first, second],
      [first, second],
      [first, second, cutscene]
    ]) {
      const passes = components.map((component) => new CameraPass(component, frame));
      covers.report(passes, covers.find(passes));
    }

    assert.deepStrictEqual(
      onCovered.mock.calls.map((call) => call.arguments),
      [[{ camera: first, by: second }]]
    );
  });
});
