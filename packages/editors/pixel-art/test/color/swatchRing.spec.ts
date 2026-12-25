// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Color,
  ColorSpace
} from "@jolly-pixel/color";

// Import Internal Dependencies
import { swatchRing } from "../../src/color/swatchRing.ts";

function measureRing(
  input: string
) {
  const swatch = Color.parse(input);
  assert.ok(swatch);
  const { light, dark } = swatchRing(swatch);

  return {
    swatch,
    light: Color.from(light),
    dark: Color.from(dark)
  };
}

function luminance(
  color: Color
): number {
  return color.contrastWith(Color.black);
}

describe("swatchRing", () => {
  test("keeps at least 3:1 contrast with opaque swatches in both schemes", () => {
    for (const input of [
      "#ffffff",
      "#000000",
      "#fff27a",
      "#3c5bd6",
      "#123a33",
      "#c2333c",
      "#8a93a3",
      "#777777"
    ]) {
      const { swatch, light, dark } = measureRing(input);

      assert.ok(light.contrastWith(swatch) >= 3, `${input} on light`);
      assert.ok(dark.contrastWith(swatch) >= 3, `${input} on dark`);
    }
  });

  test("is darker in the light scheme and lighter in the dark one, unless the swatch is near white", () => {
    const blue = measureRing("#3c5bd6");
    assert.ok(luminance(blue.dark) > luminance(blue.swatch));
    assert.ok(luminance(blue.light) < luminance(blue.swatch));

    const yellow = measureRing("#fff27a");
    assert.ok(luminance(yellow.dark) < luminance(yellow.swatch));
  });

  test("keeps the hue of a saturated swatch", () => {
    const { swatch, light, dark } = measureRing("#c2333c");
    const { h } = ColorSpace.oklch.fromRgb(swatch);

    for (const shade of [light, dark]) {
      const delta = Math.abs(ColorSpace.oklch.fromRgb(shade).h - h);
      assert.ok(Math.min(delta, 360 - delta) < 10);
    }
  });

  test("measures a transparent swatch against the light checkerboard", () => {
    const { light, dark } = measureRing("rgba(0, 0, 0, 0)");
    const checker = luminance(measureRing("#cccccc").swatch);

    assert.ok(luminance(dark) < checker);
    assert.ok(luminance(light) < checker);
  });
});
