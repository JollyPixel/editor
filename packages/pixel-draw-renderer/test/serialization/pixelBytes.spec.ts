// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  decodePixelBytes,
  decodePngPixels,
  encodePixelBytes,
  encodePngPixels
} from "#src/serialization/pixelBytes.ts";
import {
  InvalidPixelArtFileError
} from "#src/serialization/errors/InvalidPixelArtFileError.ts";

// CONSTANTS
const kSize = { x: 2, y: 2 };
const kPixels = [
  10, 20, 30, 255,
  0, 0, 0, 0,
  255, 0, 128, 64,
  1, 2, 3, 4
];

test("pixel bytes use the padded base64 of the view, not of its backing buffer", () => {
  const backing = Uint8Array.from([9, 9, 9, 9, 10, 20, 30, 255, 0, 0, 0, 0]);

  assert.equal(encodePixelBytes(backing.subarray(4)), "ChQe/wAAAAA=");
  assert.deepEqual(
    decodePixelBytes("ChQe/wAAAAA="),
    Uint8ClampedArray.from([10, 20, 30, 255, 0, 0, 0, 0])
  );
});

test("PNG pixels hold the exact bytes within the size, read before the first await", async() => {
  const source = Uint8ClampedArray.from([...kPixels, 7, 7, 7, 7]);
  const encoding = encodePngPixels(source, kSize);
  source.fill(0);
  const encoded = await encoding;

  assert.equal(encoded.format, "png");
  assert.deepEqual(
    [...await decodePngPixels(encoded, kSize)],
    kPixels
  );
  for (const size of [{ x: 4, y: 2 }, { x: 2, y: 1 }]) {
    await assert.rejects(
      decodePngPixels(encoded, size),
      InvalidPixelArtFileError
    );
  }
});
