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
import {
  createRenderComponent,
  LEFT_HALF,
  type RenderComponentStubOptions,
  RIGHT_HALF
} from "../helpers.ts";

// CONSTANTS
const kMinimap = { x: 0.7, y: 0.7, width: 0.3, height: 0.3 };
const kEmpty = new THREE.Scene();
const kSky = new THREE.Scene();
kSky.background = new THREE.Color(0x000000);
const kSkyNode = new THREE.Scene();
kSkyNode.backgroundNode = color(0x000000);

describe("Systems.Rendering.CameraCovers", () => {
  const canvas = new Systems.CanvasDimensions(800, 600);
  function postProcessing(): THREE.Node {
    return new THREE.Node();
  }
  const cases: [string, THREE.Scene, RenderComponentStubOptions[], number[]][] = [
    ["every camera before the last fullscreen one over a background", kSky, [{}, {}, {}], [0, 1]],
    ["a camera over a background node", kSkyNode, [{}, {}], [0]],
    ["a camera under a post-processed one", kEmpty, [{}, { postProcessing }], [0]],
    ["a viewport that lies inside a later one", kEmpty, [
      { viewport: { x: 0.6, y: 0.2, width: 0.2, height: 0.2 } },
      { viewport: LEFT_HALF },
      { viewport: RIGHT_HALF }
    ], [0]],
    ["no fullscreen camera without a background", kEmpty, [{}, {}, { viewport: kMinimap }], []],
    ["no camera under an overlay", kSky, [{}, { overlay: true }], []],
    ["no half of a split screen", kSky, [{ viewport: LEFT_HALF }, { viewport: RIGHT_HALF }], []],
    ["no fullscreen camera under a smaller one", kSky, [{}, { viewport: kMinimap }], []]
  ];

  for (const [name, scene, cameras, covered] of cases) {
    test(`should cover ${name}`, () => {
      const frame = { scene, canvas, postProcessing: null };
      const passes = cameras.map((options) => new CameraPass(createRenderComponent(options), frame));
      const covers = new CameraCovers(() => void 0).find(passes);

      assert.deepStrictEqual([...covers.keys()].map((pass) => passes.indexOf(pass)).sort(), covered);
    });
  }

  test("should keep a camera under an overlay when the scene is post-processed", () => {
    const frame = { scene: kSky, canvas, postProcessing };
    const passes = [false, true].map(
      (overlay) => new CameraPass(createRenderComponent({ overlay }), frame)
    );

    assert.strictEqual(new CameraCovers(() => void 0).find(passes).size, 0);
  });

  test("should report a covered camera once, unless it was drawn before", () => {
    const onCovered = mock.fn((_covered: CoveredCamera) => void 0);
    const covers = new CameraCovers(onCovered);
    const [first, second, cutscene] = Array.from({ length: 3 }, () => createRenderComponent());
    const frame = { scene: kSky, canvas, postProcessing: null };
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
