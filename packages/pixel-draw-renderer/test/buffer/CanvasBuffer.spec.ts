// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CanvasBuffer } from "#src/buffer/CanvasBuffer.ts";
import type { SelectionRect, Vec2 } from "#src/types.ts";
import {
  canvasPixels,
  context2d,
  decodedImage,
  readPixel
} from "../fixtures/canvas.ts";
import {
  BLUE,
  RED,
  WHITE,
  rgba
} from "../helpers/colors.ts";

// CONSTANTS
const kMaxSize = 32;

function createBuffer(
  size: Vec2 = { x: 4, y: 4 }
) {
  const buffer = new CanvasBuffer({ size, maxSize: kMaxSize });
  const canvas = buffer.canvas();
  const events: [string, SelectionRect | Vec2][] = [];
  buffer.on("changed", ({ bounds }) => events.push(["changed", bounds]));
  buffer.on("resized", (event) => events.push(["resized", event.size]));
  buffer.on("replaced", (event) => events.push(["replaced", event.size]));

  return {
    buffer,
    canvas,
    events,
    mirrored: (x: number, y: number) => readPixel(
      canvasPixels(canvas),
      { x, y },
      canvas.width
    )
  };
}

function paintedCanvas(
  width: number,
  height: number
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = context2d(canvas);
  context.fillStyle = "#0a141e";
  context.fillRect(3, 2, 1, 1);

  return canvas;
}

describe("CanvasBuffer", () => {
  test("exposes its maximum size and pixels that don't alias the buffer", () => {
    const { buffer } = createBuffer();
    assert.equal(buffer.maxSize, kMaxSize);

    buffer.pixels().fill(9);
    assert.deepEqual(buffer.samplePixel(0, 0), rgba(WHITE));

    buffer.pixels({ copy: false }).fill(9);
    assert.deepEqual(buffer.samplePixel(0, 0), [9, 9, 9, 9]);
  });

  test("drawPixels mirrors any iterable in one sync and reports its bounding box", (t) => {
    const { buffer, canvas, events, mirrored } = createBuffer({ x: 8, y: 8 });
    buffer.drawPixels([{ x: 2, y: 3 }], BLUE);
    events.length = 0;
    const putImageData = t.mock.method(context2d(canvas), "putImageData");

    buffer.drawPixels(
      new Set([{ x: 1, y: 2 }, { x: 4, y: 3 }]),
      RED
    );

    assert.equal(putImageData.mock.callCount(), 1);
    assert.deepEqual(events, [
      ["changed", { x: 1, y: 2, width: 4, height: 2 }]
    ]);
    assert.deepEqual(mirrored(1, 2), rgba(RED));
    assert.deepEqual(mirrored(4, 3), rgba(RED));
    assert.deepEqual(mirrored(2, 3), rgba(BLUE), "undrawn pixel of the box");
  });

  test("drawColorGroups writes every group and reports their union once", () => {
    const { buffer, events, mirrored } = createBuffer({ x: 8, y: 8 });

    buffer.drawColorGroups([
      {
        color: RED,
        positions: [{ x: 0, y: 0 }]
      },
      {
        color: BLUE,
        positions: [{ x: 5, y: 6 }]
      }
    ]);

    assert.deepEqual(events, [
      ["changed", { x: 0, y: 0, width: 6, height: 7 }]
    ]);
    assert.deepEqual(mirrored(0, 0), rgba(RED));
    assert.deepEqual(mirrored(5, 6), rgba(BLUE));
  });

  test("drawMaskedRegion mirrors the masked cells of the clipped rect", () => {
    const { buffer, events, mirrored } = createBuffer({ x: 3, y: 3 });
    const cells = Array.from({ length: 9 }, (_, r) => {
      return { r, g: 0, b: 0, a: 255 };
    });

    for (const [x, y] of [[-1, -1], [2, 2]] as const) {
      const rect = { x, y, width: 3, height: 3 };
      buffer.drawMaskedRegion(
        rect,
        cells,
        cells.map((_, index) => index !== 5)
      );
      assert.deepEqual(events.pop(), ["changed", rect]);
    }

    assert.deepEqual(mirrored(0, 0), [4, 0, 0, 255]);
    assert.deepEqual(mirrored(1, 0), rgba(WHITE), "unmasked cell");
    assert.deepEqual(mirrored(0, 1), [7, 0, 0, 255]);
    assert.deepEqual(mirrored(1, 1), [8, 0, 0, 255]);
    assert.deepEqual(mirrored(2, 2), [0, 0, 0, 255]);
    assert.deepEqual(mirrored(2, 1), rgba(WHITE));
  });

  test("skips the canvas sync when a write is entirely out of bounds", (t) => {
    const { buffer, canvas } = createBuffer();
    const putImageData = t.mock.method(context2d(canvas), "putImageData");

    buffer.drawPixels([{ x: -1, y: -1 }, { x: 99, y: 99 }], RED);
    buffer.drawMaskedRegion(
      { x: 10, y: 10, width: 1, height: 1 },
      [RED],
      [true]
    );

    assert.equal(putImageData.mock.callCount(), 0);
  });

  test("resize restores the committed pixels on the same canvas", () => {
    const { buffer, canvas, events, mirrored } = createBuffer();
    buffer.drawPixels([{ x: 2, y: 2 }], RED);
    buffer.copyToMaster();
    events.length = 0;

    buffer.resize({ x: 8, y: 6 });

    assert.equal(buffer.canvas(), canvas);
    assert.deepEqual([canvas.width, canvas.height], [8, 6]);
    assert.deepEqual(mirrored(2, 2), rgba(RED));
    assert.deepEqual(events, [["resized", { x: 8, y: 6 }]]);
  });

  describe("loadTexture", () => {
    for (const [name, toSource] of [
      ["canvas", (canvas: HTMLCanvasElement) => canvas],
      ["decoded image", decodedImage]
    ] as const) {
      test(`copies a ${name} without adopting it`, () => {
        const { buffer, canvas, events, mirrored } = createBuffer();
        const painted = paintedCanvas(6, 5);

        buffer.loadTexture(toSource(painted));

        assert.equal(buffer.canvas(), canvas);
        assert.deepEqual(events, [["replaced", { x: 6, y: 5 }]]);
        assert.deepEqual(buffer.samplePixel(3, 2), [10, 20, 30, 255]);
        assert.deepEqual(mirrored(3, 2), [10, 20, 30, 255]);
        assert.deepEqual(mirrored(0, 0), [0, 0, 0, 0]);

        buffer.drawPixels([{ x: 3, y: 2 }], RED);
        assert.deepEqual(
          readPixel(canvasPixels(painted), { x: 3, y: 2 }, 6),
          [10, 20, 30, 255]
        );
      });
    }

    test("sizes an image from its natural size, or its attributes when undecoded", () => {
      for (const [naturalWidth, naturalHeight, expected] of [
        [6, 5, { x: 6, y: 5 }],
        [0, 0, { x: 3, y: 2 }]
      ] as const) {
        const { buffer, canvas } = createBuffer();
        const image = document.createElement("img");
        image.width = 3;
        image.height = 2;
        Object.defineProperties(image, {
          naturalWidth: { value: naturalWidth },
          naturalHeight: { value: naturalHeight }
        });

        buffer.loadTexture(image);

        assert.deepEqual(buffer.size(), expected);
        assert.deepEqual({ x: canvas.width, y: canvas.height }, expected);
      }
    });

    test("rejects an oversized source before replacing anything", () => {
      const { buffer, events } = createBuffer();

      assert.throws(
        () => buffer.loadTexture(paintedCanvas(kMaxSize + 1, 1)),
        RangeError
      );
      assert.deepEqual(buffer.size(), { x: 4, y: 4 });
      assert.deepEqual(events, []);
    });
  });

  test("repaints the canvas when the browser restores a lost context", () => {
    const { buffer, canvas, events, mirrored } = createBuffer({ x: 4, y: 3 });
    buffer.drawPixels([{ x: 2, y: 1 }], RED);
    context2d(canvas).clearRect(0, 0, 4, 3);
    events.length = 0;

    canvas.dispatchEvent(new Event("contextrestored"));

    assert.deepEqual(mirrored(2, 1), rgba(RED));
    assert.deepEqual(events, [
      ["changed", { x: 0, y: 0, width: 4, height: 3 }]
    ]);
  });
});
