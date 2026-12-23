// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SelectionContent } from "#src/selection/SelectionContent.ts";
import { PixelBuffer } from "#src/buffer/PixelBuffer.ts";
import type { SelectionRect } from "#src/types.ts";
import {
  BLUE,
  RED,
  TRANSPARENT,
  WHITE
} from "../helpers/colors.ts";

// CONSTANTS
const kAsymmetricMask = [true, false, true, true, false, false];

function createContent(
  rect: SelectionRect,
  mask = Array.from({ length: rect.width * rect.height }, () => true)
): SelectionContent {
  return new SelectionContent({
    rect,
    pixels: mask.map((_, r) => {
      return { r, g: 0, b: 0, a: 255 };
    }),
    mask
  });
}

function reds(
  content: SelectionContent
): number[] {
  return content.pixels.map((pixel) => pixel.r);
}

describe("SelectionContent", () => {
  test("capture reads pixels in row-major order, transparent when out of bounds", () => {
    const buffer = new PixelBuffer({ size: { x: 3, y: 3 } });
    buffer.drawPixels([{ x: 2, y: 1 }], RED);
    buffer.drawPixels([{ x: 1, y: 2 }], BLUE);

    const inside = SelectionContent.capture(
      buffer,
      { x: 1, y: 1, width: 2, height: 2 }
    );
    assert.deepEqual(inside.pixels, [WHITE, RED, BLUE, WHITE]);
    assert.deepEqual(inside.mask, [true, true, true, true]);
    assert.deepEqual(
      SelectionContent.capture(buffer, { x: 2, y: 2, width: 2, height: 1 }).pixels,
      [WHITE, TRANSPARENT]
    );
  });

  test("rejects pixels or a mask that don't match the rect, and an empty mask", () => {
    const rect = { x: 0, y: 0, width: 2, height: 1 };

    for (const [pixels, mask] of [
      [[RED], [true, true]],
      [[RED, RED], [true]],
      [[RED, RED], [false, false]]
    ] as const) {
      const data = { rect, pixels: [...pixels], mask: [...mask] };
      assert.equal(SelectionContent.parse(data), null);
      assert.throws(() => new SelectionContent(data), RangeError);
    }
  });

  test("parse and toJSON round-trip through independent copies", () => {
    const expected = createContent(
      { x: 3, y: 4, width: 2, height: 1 },
      [true, false]
    ).toJSON();
    const data = structuredClone(expected);
    const content = SelectionContent.parse(data);
    assert.ok(content);

    for (const exposed of [data, content.toJSON()]) {
      exposed.rect.x = 9;
      exposed.pixels[0].r = 99;
      exposed.mask[0] = false;

      assert.deepEqual(content.toJSON(), expected);
    }
  });

  test("hitTest and positions follow the mask in texture coordinates", () => {
    const content = createContent(
      { x: 4, y: 2, width: 2, height: 2 },
      [true, false, false, true]
    );

    assert.deepEqual(
      [...content.positions()],
      [{ x: 4, y: 2 }, { x: 5, y: 3 }]
    );
    for (const [x, y, expected] of [
      [4, 2, true],
      [5, 2, false],
      [4, 3, false],
      [5, 3, true],
      [6, 2, false]
    ] as const) {
      assert.equal(content.hitTest({ x, y }), expected, `${x},${y}`);
    }
  });

  test("movedTo keeps the content and erased overwrites only its masked-in cells", () => {
    const mask = [true, false, false, true];
    const content = createContent({ x: 0, y: 0, width: 2, height: 2 }, mask);

    assert.deepEqual(content.movedTo({ x: 7, y: 8 }).toJSON(), {
      ...content.toJSON(),
      rect: { x: 7, y: 8, width: 2, height: 2 }
    });
    const erased = content.erased(WHITE);
    assert.deepEqual(reds(erased), [255, 1, 2, 255]);
    assert.deepEqual(erased.mask, mask);
  });

  test("rotates and flips the pixels with their mask", () => {
    const rect = { x: 5, y: 5, width: 2, height: 3 };
    const turned = { x: 5, y: 6, width: 3, height: 2 };
    const content = createContent(rect, kAsymmetricMask);

    for (const [transformed, expectedRect, expectedReds] of [
      [content.rotated("cw"), turned, [4, 2, 0, 5, 3, 1]],
      [content.rotated("ccw"), turned, [1, 3, 5, 0, 2, 4]],
      [content.flippedHorizontal(), rect, [1, 0, 3, 2, 5, 4]],
      [content.flippedVertical(), rect, [4, 5, 2, 3, 0, 1]]
    ] as const) {
      assert.deepEqual(transformed.rect, expectedRect);
      assert.deepEqual(reds(transformed), expectedReds);
      assert.deepEqual(
        transformed.mask,
        expectedReds.map((index) => kAsymmetricMask[index])
      );
    }
  });

  test("a full turn restores the rect, and a square never leaves its place", () => {
    const rect = { x: 5, y: 5, width: 2, height: 4 };
    const content = createContent(rect);
    const turned = Array.from({ length: 4 }).reduce<SelectionContent>(
      (current) => current.rotated("cw"),
      content
    );

    assert.deepEqual(turned.toJSON(), content.toJSON());
    const square = { x: 3, y: 4, width: 2, height: 2 };
    assert.deepEqual(createContent(square).rotated("cw").rect, square);
  });
});
