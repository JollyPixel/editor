// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { CameraRegion } from "../../../../src/rendering/compositing/CameraRegion.ts";
import {
  createRendererSpy,
  LEFT_HALF,
  RIGHT_HALF
} from "../helpers.ts";

describe("Systems.Rendering.CameraRegion", () => {
  const canvas = new Systems.CanvasDimensions(800, 600);

  function createRegion(
    viewport: Systems.RenderViewport | null,
    dimensions = canvas
  ): CameraRegion {
    return new CameraRegion(
      viewport === null ? null : new Systems.Viewport(viewport),
      dimensions
    );
  }

  function apply(
    region: CameraRegion
  ) {
    const renderer = createRendererSpy();
    region.applyTo(renderer as any);

    return {
      viewport: renderer.setViewport.mock.calls[0].arguments,
      scissor: renderer.setScissor.mock.calls[0]?.arguments,
      scissorTest: renderer.setScissorTest.mock.calls[0].arguments[0]
    };
  }

  test("should cover the whole canvas, unscissored, without a viewport", () => {
    assert.deepStrictEqual(apply(createRegion(null)), {
      viewport: [0, 0, 800, 600],
      scissor: undefined,
      scissorTest: false
    });
  });

  test("should place a viewport from the bottom of the canvas", () => {
    const viewport = { x: 0, y: 0.75, width: 1, height: 0.25 };

    assert.deepStrictEqual(apply(createRegion(viewport)), {
      viewport: [0, 0, 800, 150],
      scissor: [0, 0, 800, 150],
      scissorTest: true
    });
  });

  test("should scissor a viewport that overflows the canvas, without squashing it", () => {
    const viewport = { x: 0.5, y: 0.5, width: 1, height: 1 };

    assert.deepStrictEqual(apply(createRegion(viewport)), {
      viewport: [400, -300, 800, 600],
      scissor: [400, 0, 400, 300],
      scissorTest: true
    });
  });

  test("should contain every viewport in the full canvas, whatever its size", () => {
    for (const dimensions of [canvas, new Systems.CanvasDimensions(801, 601)]) {
      const full = createRegion(null, dimensions);
      for (const viewport of [
        LEFT_HALF,
        RIGHT_HALF,
        { x: 0.5, y: 0.5, width: 0.5, height: 0.5 },
        { x: 0.5, y: 0.5, width: 1, height: 1 }
      ]) {
        assert.ok(full.contains(createRegion(viewport, dimensions)));
      }
    }
  });

  test("should not contain a region that reaches outside", () => {
    const right = createRegion(RIGHT_HALF);

    assert.ok(right.contains(createRegion({ x: 0.6, y: 0.2, width: 0.2, height: 0.2 })));
    assert.ok(!right.contains(createRegion({ x: 0.4, y: 0.2, width: 0.2, height: 0.2 })));
    assert.ok(!right.contains(createRegion(LEFT_HALF)));
    assert.ok(!right.contains(createRegion(null)));
  });
});
