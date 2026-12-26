// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  mock,
  test
} from "node:test";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { ViewHelper } from "three/addons/helpers/ViewHelper.js";

// Import Internal Dependencies
import {
  mountViewHelper,
  type ViewHelperHost
} from "../../../src/runtime/viewHelper/mountViewHelper.ts";
import {
  ViewHelperSettings,
  type ViewHelperOptions
} from "../../../src/runtime/viewHelper/ViewHelperSettings.ts";
import { stubProperty } from "../../helpers/stubProperty.ts";
import { createRenderComponent } from "../../systems/rendering/helpers.ts";

function mount(
  options: ViewHelperOptions = {},
  ...depths: number[]
) {
  const renders: (ViewHelper & { camera: THREE.Camera; })[] = [];
  const source = {
    isWebGPURenderer: true,
    clearDepth: mock.fn(),
    setViewport: mock.fn(),
    getViewport: (target: THREE.Vector4) => target.set(0, 0, 100, 100),
    render: (helper: ViewHelper & { camera: THREE.Camera; }) => renders.push(helper)
  };
  const handlers = new Set<unknown>();
  const components = depths.map((depth) => createRenderComponent({ depth }));
  const invalidate = mock.fn();
  const settings = new ViewHelperSettings(options, invalidate);
  const mounted = mountViewHelper({
    canvas: document.createElement("canvas"),
    renderComponents: components,
    on: (_type, handler) => handlers.add(handler),
    off: (_type, handler) => handlers.delete(handler)
  } as ViewHelperHost, settings);

  return {
    components,
    renders,
    handlers,
    settings,
    invalidate,
    mounted,
    draw(): void {
      for (const handler of handlers) {
        (handler as (event: { source: object; }) => void)({ source });
      }
    }
  };
}

describe("mountViewHelper", () => {
  stubProperty(HTMLCanvasElement.prototype, "getContext", () => new Proxy({}, {
    get: () => () => undefined,
    set: () => true
  }));

  test("follows the first camera of the lowest depth until disposed", () => {
    const { components, renders, handlers, mounted, draw } = mount();
    draw();
    assert.equal(renders.length, 0);

    const [deep, main, tie, lowest] = [5, 0, 0, -1].map((depth) => createRenderComponent({ depth }));
    components.push(deep, main, tie);
    draw();
    draw();
    components.push(lowest);
    draw();
    assert.deepEqual(
      renders.map(({ camera }) => [main, lowest].findIndex(({ threeCamera }) => threeCamera === camera)),
      [0, 0, 1]
    );
    assert.equal(renders[0], renders[1]);

    mounted.dispose();
    assert.equal(handlers.size, 0);
  });

  test("anchors the helper in its corner with the inset", () => {
    for (const [options, location] of [
      [{ position: "top-left", inset: 12 }, { top: 12, bottom: 0, left: 12, right: 0 }],
      [{ position: "top-right", inset: 12 }, { top: 12, bottom: 0, left: null, right: 12 }],
      [{ position: "bottom-left", inset: 12 }, { top: null, bottom: 12, left: 12, right: 0 }],
      [{ position: "bottom-right", inset: 12 }, { top: null, bottom: 12, left: null, right: 12 }],
      [{}, { top: null, bottom: 0, left: null, right: 0 }]
    ] as const) {
      const { renders, draw } = mount(options, 0);
      draw();

      assert.deepEqual(renders[0].location, location);
    }
  });

  test("skips drawing while hidden and requests a frame on each change", () => {
    const { renders, settings, invalidate, draw } = mount({}, 0);
    settings.hidden = true;
    settings.hidden = true;
    draw();
    assert.equal(renders.length, 0);

    settings.hidden = false;
    draw();
    assert.equal(renders.length, 1);
    assert.equal(invalidate.mock.callCount(), 2);
  });
});
