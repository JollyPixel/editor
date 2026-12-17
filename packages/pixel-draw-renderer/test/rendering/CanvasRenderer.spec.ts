// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CanvasBuffer } from "#src/buffer/CanvasBuffer.ts";
import { GridLines } from "#src/grid/GridLines.ts";
import { TextureGrid } from "#src/grid/TextureGrid.ts";
import { CanvasRenderer } from "#src/rendering/CanvasRenderer.ts";
import { Viewport } from "#src/rendering/Viewport.ts";
import {
  canvasPixels,
  readPixel
} from "../fixtures/canvas.ts";

// CONSTANTS
const kOdd = [255, 0, 0, 255];
const kEven = [0, 0, 255, 255];

describe("CanvasRenderer", () => {
  test("fills the checkerboard up to the edges after every resize", () => {
    const size = { x: 16, y: 16 };
    const viewport = new Viewport({ textureSize: size, zoom: 1 });
    const renderer = new CanvasRenderer({
      viewport,
      canvasBuffer: new CanvasBuffer({
        size,
        defaultColor: { r: 0, g: 0, b: 0, a: 0 },
        maxSize: 16
      }),
      gridLines: new GridLines({
        grid: new TextureGrid(),
        viewport
      }),
      bgSquareSize: 3,
      bgColors: { odd: "#ff0000", even: "#0000ff" }
    });

    for (const [width, height] of [[7, 5], [11, 8]]) {
      renderer.resize(width, height);
      viewport.updateCanvasSize(width, height);
      renderer.drawFrame();

      const pixels = canvasPixels(renderer.canvas());
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const isOdd = (Math.floor(x / 3) + Math.floor(y / 3)) % 2 === 0;
          assert.deepStrictEqual(
            readPixel(pixels, { x, y }, width),
            isOdd ? kOdd : kEven
          );
        }
      }
    }
  });
});
