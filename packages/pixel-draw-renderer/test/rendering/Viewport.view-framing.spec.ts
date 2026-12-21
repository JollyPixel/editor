// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Viewport } from "#src/rendering/Viewport.ts";

function makeViewport(
  zoomMax = 32
): Viewport {
  const vp = new Viewport({
    textureSize: {
      x: 64,
      y: 64
    },
    zoom: 4,
    zoomMax
  });
  vp.updateCanvasSize(200, 100);

  return vp;
}

describe("Viewport framing property", () => {
  test("reads the texture point at the centre of the canvas and the zoom", () => {
    const vp = new Viewport({
      textureSize: {
        x: 8,
        y: 8
      },
      zoom: 4
    });
    vp.updateCanvasSize(100, 60);
    vp.centerTexture();

    assert.deepEqual(vp.framing, {
      center: { x: 4, y: 4 },
      zoom: 4
    });
  });

  test("puts a texture point at the centre of a canvas of another size", () => {
    const vp = makeViewport();

    vp.framing = {
      center: { x: 10.5, y: 40 },
      zoom: 8
    };

    assert.deepEqual(vp.toScreen({ x: 10.5, y: 40 }), { x: 100, y: 50 });
    assert.deepEqual(vp.framing, {
      center: { x: 10.5, y: 40 },
      zoom: 8
    });
  });

  test("keeps the zoom within its bounds and stops an eased zoom", () => {
    const vp = makeViewport(16);
    vp.applyZoom(-100, 0, 0);

    vp.framing = {
      center: { x: 32, y: 32 },
      zoom: 100
    };

    assert.deepEqual(
      [vp.zoom.value, vp.zoom.isAnimating, vp.update(16)],
      [16, false, false]
    );
  });

  test("emits changed once when set", () => {
    const vp = makeViewport();
    let changes = 0;
    vp.on("changed", () => changes++);

    vp.framing = {
      center: { x: 2, y: 2 },
      zoom: 8
    };

    assert.strictEqual(changes, 1);
  });
});
