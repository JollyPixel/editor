// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { encodePng } from "@jolly-pixel/image";

// Import Internal Dependencies
import { createPixelBufferFromPng } from "#src/buffer/fromPng.ts";

function png(
  width: number,
  height: number
): Promise<Uint8Array> {
  return encodePng({
    width,
    height,
    data: Uint8ClampedArray.from(
      { length: width * height * 4 },
      (_, index) => (index % 4 === 3 ? 255 : index % 251)
    )
  });
}

test("createPixelBufferFromPng keeps the image size and its exact samples", async() => {
  const buffer = await createPixelBufferFromPng(await png(2, 1));

  assert.deepEqual(buffer.size(), { x: 2, y: 1 });
  assert.deepEqual([...buffer.pixels()], [0, 1, 2, 255, 4, 5, 6, 255]);
});

test("createPixelBufferFromPng allows 2048, a larger image, or an explicit maxSize", async() => {
  for (const [width, height, maxSize, expected] of [
    [4, 4, undefined, 2048],
    [2049, 1, undefined, 2049],
    [1, 2049, undefined, 2049],
    [4, 4, 64, 64]
  ] as const) {
    const buffer = await createPixelBufferFromPng(
      await png(width, height),
      { maxSize }
    );

    assert.equal(buffer.maxSize, expected);
  }
});
