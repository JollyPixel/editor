// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  ThreeRenderer,
  type ThreeRendererConstructorOptions
} from "../../../src/rendering/ThreeRenderer.ts";
import { ThreeSceneGraph } from "../../../src/scene/ThreeSceneGraph.ts";
import {
  createRenderComponent,
  createRendererSpy
} from "./helpers.ts";

// CONSTANTS
const kGeometry = new THREE.BoxGeometry();
const kMaterial = new THREE.MeshBasicMaterial();

function setup(
  fields: object = {},
  options: ThreeRendererConstructorOptions = {}
) {
  const source = Object.assign(createRendererSpy(), fields);
  const renderer = new ThreeRenderer(source as any, options);
  const events: string[] = [];
  for (const type of ["draw", "presented", "resize", "compiled", "cameraCovered"] as const) {
    renderer.on(type, () => events.push(type));
  }

  return { source, renderer, events };
}

describe("Systems.Rendering.ThreeRenderer", () => {
  test("should report a lost device after the three.js handler", () => {
    const calls: unknown[] = [];
    const { source, renderer } = setup({ onDeviceLost: () => calls.push("three") });
    renderer.on("deviceLost", (info) => calls.push(info));
    const info = { api: "WebGPU", message: "GPU reset", reason: "unknown" };
    source.onDeviceLost({ ...info, originalEvent: null });

    assert.deepStrictEqual(calls, ["three", info]);
  });

  test("should adapt the pixel ratio only when built adaptive", () => {
    const ratios: number[] = [];
    function setPixelRatio(
      ratio: number
    ): void {
      ratios.push(ratio);
    }
    setup({ setPixelRatio }).renderer.adaptPixelRatio(1.5);
    setup({ setPixelRatio }, { adaptivePixelRatio: true }).renderer.adaptPixelRatio(2);

    assert.deepStrictEqual(ratios, [2]);
  });

  test("should draw the cameras once the canvas has the size of its parent", () => {
    const { source, renderer, events } = setup();
    const parent = document.createElement("div");
    parent.getBoundingClientRect = () => new DOMRect(0, 0, 640.5, 360);
    parent.append(source.domElement);
    document.body.append(parent);
    const graph = new ThreeSceneGraph();
    graph.scene.background = new THREE.Color(0x000000);
    const tiles = new THREE.Group().add(...[0, 1].map(() => new THREE.Mesh(kGeometry, kMaterial)));
    graph.scene.add(tiles);
    graph.batches.track(tiles);
    const [covered, camera] = [createRenderComponent(), createRenderComponent()];
    renderer.addRenderComponent(covered);
    renderer.addRenderComponent(camera);
    renderer.draw(graph);
    assert.deepStrictEqual(events, []);

    renderer.observeResize();
    renderer.draw(graph);
    renderer.draw(graph);
    assert.deepStrictEqual(
      source.setSize.mock.calls.map((call) => call.arguments),
      [[641, 360, false]]
    );
    assert.strictEqual(graph.batches.batchedCount, 2);
    assert.deepStrictEqual(
      events,
      ["resize", "draw", "cameraCovered", "presented", "draw", "presented"]
    );
    assert.strictEqual(source.render.mock.calls[0].arguments[1], camera.threeCamera);

    renderer.removeRenderComponent(camera);
    assert.deepStrictEqual(renderer.renderComponents, [covered]);
    renderer.lockAspectRatio(1);
    assert.deepStrictEqual([renderer.ratio, renderer.canvas.style.margin], [1, "0px"]);
    renderer.unlockAspectRatio();
    assert.deepStrictEqual([renderer.ratio, renderer.canvas.style.margin], [null, "auto"]);

    renderer.dispose();
    parent.remove();
    assert.deepStrictEqual(source.setAnimationLoop.mock.calls[0].arguments, [null]);
    assert.strictEqual(source.dispose.mock.callCount(), 1);
    assert.deepStrictEqual(renderer.renderComponents, []);
  });

  test("should refit an observed canvas as soon as its aspect ratio changes", (t) => {
    const { source, renderer } = setup();
    const parent = document.createElement("div");
    parent.getBoundingClientRect = () => new DOMRect(0, 0, 400, 300);
    parent.append(source.domElement);
    document.body.append(parent);
    t.mock.method(document.body, "getBoundingClientRect", () => new DOMRect(0, 0, 800, 300));
    const observe = t.mock.method(ResizeObserver.prototype, "observe");
    const disconnect = t.mock.method(ResizeObserver.prototype, "disconnect");
    renderer.lockAspectRatio(1).unlockAspectRatio();
    assert.strictEqual(observe.mock.callCount(), 0);

    renderer.observeResize();
    renderer.resize();
    renderer.lockAspectRatio(2);
    renderer.unlockAspectRatio();
    assert.deepStrictEqual(
      source.setSize.mock.calls.map((call) => call.arguments),
      [[400, 300, false], [600, 300, false], [400, 300, false]]
    );
    assert.deepStrictEqual(
      observe.mock.calls.map((call) => call.arguments[0]),
      [parent, document.body, parent]
    );
    assert.strictEqual(disconnect.mock.callCount(), 2);
    renderer.dispose();
    parent.remove();
  });

  test("should present a held frame once the canvas is resized", (t) => {
    const backend = {
      createRenderPipeline: (_renderObject: unknown, promises: Promise<void>[] | null) => {
        promises?.push(Promise.withResolvers<void>().promise);
      }
    };
    const { source, renderer } = setup({ backend });
    let width = 400;
    t.mock.method(
      source.domElement,
      "getBoundingClientRect",
      () => new DOMRect(0, 0, width, 300)
    );
    const graph = new ThreeSceneGraph();
    let presented = 0;
    source.render.mock.mockImplementation(() => {
      presented += Number(source.getRenderTarget() === null);
    });
    function draw(): number {
      presented = 0;
      renderer.draw(graph);

      return presented;
    }
    renderer.observeResize();
    renderer.addRenderComponent(createRenderComponent());
    assert.strictEqual(draw(), 1);

    backend.createRenderPipeline({}, null);
    graph.scene.fog = new THREE.Fog(0xffffff);
    assert.strictEqual(draw(), 0);
    width = 500;
    renderer.unobserveResize();
    renderer.observeResize();
    assert.strictEqual(draw(), 1);
    renderer.dispose();
  });

  test("should compile pipelines asynchronously and settle once all of them have", async() => {
    const compiles: PromiseWithResolvers<void>[] = [];
    const backend = {
      createRenderPipeline(
        _renderObject: unknown,
        promises: Promise<void>[] | null
      ) {
        if (promises !== null) {
          const compile = Promise.withResolvers<void>();
          compiles.push(compile);
          promises.push(compile.promise);
        }
      }
    };
    const { renderer, events } = setup({ backend });
    await renderer.compiled();
    backend.createRenderPipeline({}, null);
    backend.createRenderPipeline({}, null);
    assert.strictEqual(renderer.pendingCompiles, 2);

    let settled = false;
    const compiled = renderer.compiled().then(() => {
      settled = true;
    });
    compiles[0].resolve();
    await new Promise(setImmediate);
    assert.strictEqual(settled, false);
    assert.deepStrictEqual(events, []);

    compiles[1].reject(new Error("invalid shader"));
    await compiled;
    assert.deepStrictEqual(events, ["compiled"]);
    assert.strictEqual(renderer.pendingCompiles, 0);
  });
});
