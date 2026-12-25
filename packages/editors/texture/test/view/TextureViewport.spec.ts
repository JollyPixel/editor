// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TextureViewport } from "#src/view/TextureViewport.ts";

// CONSTANTS
const kView = {
  width: 800,
  height: 600
};
const kSmallView = {
  width: 400,
  height: 400
};
const kSprite = {
  width: 16,
  height: 16
};

function placed(
  scale: number
): TextureViewport {
  return new TextureViewport({
    image: kSprite,
    fitted: false,
    scale,
    x: 10,
    y: 20
  });
}

describe("TextureViewport", () => {
  test("fit centers the image 64px inside the view, enlarged by whole factors up to 64x", () => {
    for (const [width, height, percent, left, top] of [
      [16, 16, 2900, 168, 68],
      [3360, 1000, 20, 64, 200],
      [1, 1, 6400, 368, 268],
      [0, 0, 100, 400, 300]
    ]) {
      const { frame, percent: actual } = TextureViewport.fit(kView, { width, height });

      assert.deepEqual([actual, frame.left, frame.top], [percent, left, top], `${width}x${height}`);
    }
  });

  test("actual size shows one image pixel per view pixel, centered", () => {
    const image = { width: 200, height: 100 };

    assert.deepEqual(TextureViewport.actualSize(kView, image).frame, {
      left: 300,
      top: 250,
      ...image
    });
  });

  test("adaptTo refits a fitted or resized image, and keeps one the user placed", () => {
    const fitted = TextureViewport.fit(kView, kSprite);

    assert.deepEqual(fitted.adaptTo(kSmallView, kSprite), TextureViewport.fit(kSmallView, kSprite));
    for (const resized of [{ width: 16, height: 32 }, { width: 32, height: 16 }]) {
      assert.deepEqual(placed(4).adaptTo(kView, resized), TextureViewport.fit(kView, resized));
    }
    for (const viewport of [
      fitted.zoomAt({ x: 0, y: 0 }, 2),
      fitted.panBy(10, 0),
      TextureViewport.actualSize(kView, kSprite)
    ]) {
      assert.equal(viewport.adaptTo(kSmallView, kSprite), viewport);
    }
  });

  test("zoomAt keeps the image pixel under the pointer in place, between 1/64x and 64x", () => {
    const { frame } = placed(2).zoomAt({ x: 110, y: 220 }, 3);

    assert.deepEqual(frame, {
      left: -190,
      top: -380,
      width: 96,
      height: 96
    });
    assert.equal(placed(1).zoomAt({ x: 0, y: 0 }, 1000).scale, 64);
    assert.equal(placed(1).zoomAt({ x: 0, y: 0 }, 0.0001).scale, 1 / 64);
  });

  test("panBy moves the image without zooming", () => {
    assert.deepEqual(placed(4).panBy(-5, 7).frame, {
      left: 5,
      top: 27,
      width: 64,
      height: 64
    });
  });
});
