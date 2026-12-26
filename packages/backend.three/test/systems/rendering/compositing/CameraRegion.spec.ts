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

  test("should place a viewport from the bottom of the canvas, scissored to it", () => {
    for (const [region, viewport, scissor] of [
      [null, [0, 0, 800, 600], undefined],
      [{ x: 0, y: 0.75, width: 1, height: 0.25 }, [0, 0, 800, 150], [0, 0, 800, 150]],
      [{ x: 0.5, y: 0.5, width: 1, height: 1 }, [400, -300, 800, 600], [400, 0, 400, 300]]
    ] as const) {
      const renderer = createRendererSpy();
      createRegion(region).applyTo(renderer as any);

      assert.deepStrictEqual(renderer.setViewport.mock.calls[0].arguments, viewport);
      assert.deepStrictEqual(renderer.setScissor.mock.calls[0]?.arguments, scissor);
      assert.deepStrictEqual(renderer.setScissorTest.mock.calls[0].arguments, [region !== null]);
    }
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
    for (const [viewport, contained] of [
      [{ x: 0.6, y: 0.2, width: 0.2, height: 0.2 }, true],
      [{ x: 0.4, y: 0.2, width: 0.2, height: 0.2 }, false],
      [LEFT_HALF, false],
      [null, false]
    ] as const) {
      assert.equal(right.contains(createRegion(viewport)), contained);
    }
  });
});
