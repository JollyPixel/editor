// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { PixelArtCanvas } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  TextureDropBounds
} from "../../../src/textures/import/TextureDropBounds.ts";

function elementAt<TTag extends "div" | "canvas">(
  tag: TTag,
  left: number,
  top: number
): HTMLElementTagNameMap[TTag] {
  return Object.assign(document.createElement(tag), {
    getBoundingClientRect: () => {
      return { left, top };
    }
  });
}

describe("TextureDropBounds", () => {
  test("tracks camera, zoom and stage offset, and contains its client points, end edges excluded", () => {
    const element = elementAt("canvas", 30, 50);
    const bounds = TextureDropBounds.measure({
      canvas: () => element,
      camera: { x: -10, y: 12 },
      zoom: { value: 3 },
      textureSize: { x: 16, y: 8 }
    } as unknown as PixelArtCanvas, elementAt("div", 20, 30));

    assert.equal(
      bounds.toStyle(),
      "left: 0px; top: 32px; width: 48px; height: 24px;"
    );
    for (const [x, y, inside] of [
      [20, 62, true],
      [67, 85, true],
      [68, 62, false],
      [20, 86, false],
      [19, 62, false],
      [20, 61, false]
    ] as const) {
      assert.equal(bounds.contains(x, y), inside, `${x}, ${y}`);
    }
  });
});
