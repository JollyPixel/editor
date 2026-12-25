// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  UVNet,
  type PixelArtCanvas
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { CanvasDefaults } from "../../src/textures/CanvasDefaults.ts";

describe("CanvasDefaults", () => {
  test("fixes the UV size and leaves the background alone by default", () => {
    assert.deepEqual({ ...new CanvasDefaults() }, {
      uvResizable: false,
      uvOverflow: 0,
      uvNet: UVNet.packed,
      backgroundColor: null
    });
  });

  test("applyTo writes the UV settings, and the background once one is resolved", () => {
    const net = new UVNet([["top"], ["front"]]);
    const canvas = {
      backgroundColor: "#123456",
      tools: { uv: { resizable: false } },
      uv: { overflow: 0, net: UVNet.packed }
    };
    const defaults = new CanvasDefaults({
      uvResizable: true,
      uvNet: net
    }).with({ uvOverflow: 4 });

    defaults.applyTo(canvas as unknown as PixelArtCanvas);
    assert.deepEqual(canvas, {
      backgroundColor: "#123456",
      tools: { uv: { resizable: true } },
      uv: { overflow: 4, net }
    });

    defaults
      .with({ backgroundColor: "#000000" })
      .applyTo(canvas as unknown as PixelArtCanvas);
    assert.equal(canvas.backgroundColor, "#000000");
  });
});
