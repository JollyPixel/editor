// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Brush, type BrushOptions } from "#src/tools/Brush.ts";
import type { BrushInkName } from "#src/tools/BrushInk.ts";
import {
  BLUE,
  RED,
  TRANSPARENT,
  WHITE
} from "../helpers/colors.ts";

// CONSTANTS
const kHalfRed = { ...RED, a: 128 };
const kPurple = { r: 128, g: 0, b: 127, a: 255 };

describe("Brush", () => {
  test("defaults to opaque black and white, a transparent eraser and size 32", () => {
    const brush = new Brush();
    assert.deepEqual(brush.paintColor("primary"), { r: 0, g: 0, b: 0, a: 255 });
    assert.deepEqual(brush.paintColor("secondary"), WHITE);
    assert.deepEqual(brush.paintColor("erase"), TRANSPARENT);
    assert.equal(brush.primary.opacity, 1);
    assert.equal(brush.size, 32);
    assert.equal(brush.ink, "blend");
    assert.deepEqual([brush.colorInline, brush.colorOutline], ["rgb(255, 255, 255)", "rgb(0, 0, 0)"]);
  });

  test("takes its colors from the options, as CSS or bytes", () => {
    const brush = new Brush({
      color: BLUE,
      secondaryColor: "#00ff00",
      eraseColor: "#ffffff",
      highlight: { colorInline: RED }
    });
    assert.equal(brush.primary.asString("hex"), "#0000ff");
    assert.equal(brush.secondary.asString("hex"), "#00ff00");
    assert.deepEqual(brush.paintColor("erase"), WHITE);
    assert.deepEqual([brush.colorInline, brush.colorOutline], ["rgb(255, 0, 0)", "rgb(0, 0, 0)"]);
  });

  test("a color and its opacity change apart", () => {
    const { primary, secondary } = new Brush({ color: "#123456" });
    primary.opacity = 0.5;
    const read = primary.asRGBA();
    assert.deepEqual(read, { r: 18, g: 52, b: 86, a: 128 });
    read.r = 255;
    assert.equal(primary.asRGBA().r, 18);

    primary.set(RED);
    assert.equal(primary.asString(), "rgba(255, 0, 0, 0.5)");
    primary.set("#0000ff", 0.25);
    assert.equal(primary.asString(), "rgba(0, 0, 255, 0.25)");
    assert.equal(secondary.opacity, 1);

    for (const [opacity, expected] of [[-1, 0], [2, 1]]) {
      primary.opacity = opacity;
      assert.equal(primary.opacity, expected, `opacity ${opacity}`);
      primary.set("#0000ff", opacity);
      assert.equal(primary.opacity, expected, `set ${opacity}`);
    }
  });

  test("swapColors exchanges both color and opacity", () => {
    const brush = new Brush({ color: "#ff0000", secondaryColor: "#0000ff" });
    brush.secondary.opacity = 128 / 255;
    brush.swapColors();

    assert.deepEqual(brush.paintColor("primary"), { ...BLUE, a: 128 });
    assert.deepEqual(brush.paintColor("secondary"), RED);
  });

  test("size stays between 1 and maxSize", () => {
    const cases: [BrushOptions, number][] = [
      [{ size: 0, maxSize: 10 }, 1],
      [{ size: 100, maxSize: 8 }, 8],
      [{ size: 4, maxSize: 0 }, 1]
    ];
    for (const [options, expected] of cases) {
      assert.equal(new Brush(options).size, expected, JSON.stringify(options));
    }
  });

  test("affectedPixels covers a square, reaching up and left when even", () => {
    for (const [size, from, to] of [[1, 5, 5], [2, 4, 5], [3, 4, 6]]) {
      const pixels = [...new Brush({ size }).affectedPixels(5, 5)];
      const xs = pixels.map(({ x }) => x);
      const ys = pixels.map(({ y }) => y);
      assert.equal(new Set(pixels.map(({ x, y }) => `${x},${y}`)).size, size ** 2, `size ${size}`);
      assert.deepEqual(
        [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
        [from, to, from, to],
        `size ${size}`
      );
    }
  });
});

describe("Brush.painter", () => {
  test("combines the color with the pixel under it as the ink says", () => {
    const cases = [
      ["blend", kHalfRed, BLUE, kPurple],
      ["blend", kHalfRed, TRANSPARENT, kHalfRed],
      ["blend", kHalfRed, { ...BLUE, a: 128 }, { r: 170, g: 0, b: 85, a: 192 }],
      ["blend", RED, BLUE, RED],
      ["blend", { ...RED, a: 0 }, BLUE, { ...RED, a: 0 }],
      ["replace", kHalfRed, BLUE, kHalfRed],
      ["lock-alpha", RED, { ...BLUE, a: 64 }, { ...RED, a: 64 }],
      ["lock-alpha", kHalfRed, BLUE, kPurple],
      ["lock-alpha", kHalfRed, TRANSPARENT, TRANSPARENT]
    ] as const;
    for (const [ink, color, under, expected] of cases) {
      const brush = new Brush({ ink });
      brush.primary.set(color, color.a / 255);
      assert.deepEqual(
        brush.painter("primary")(under),
        expected,
        `${ink} ${JSON.stringify(color)} over ${JSON.stringify(under)}`
      );
    }
  });

  test("keeps the color and ink it was created with, and always replaces when erasing", () => {
    const brush = new Brush({ color: "#ff0000", ink: "lock-alpha" });
    assert.deepEqual(brush.painter("erase")(BLUE), TRANSPARENT);

    brush.primary.opacity = 128 / 255;
    const paint = brush.painter("primary");
    brush.primary.set("#00ff00", 1);
    brush.ink = "replace";
    assert.deepEqual(paint(BLUE), kPurple);
  });

  test("rejects an unknown ink, keeping the current one", () => {
    const brush = new Brush();
    assert.throws(() => {
      brush.ink = "multiply" as BrushInkName;
    }, RangeError);
    assert.equal(brush.ink, "blend");
  });
});
