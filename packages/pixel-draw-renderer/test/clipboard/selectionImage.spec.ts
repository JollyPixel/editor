// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { decodePng } from "@jolly-pixel/image";

// Import Internal Dependencies
import {
  decodeRasterBlob,
  encodeSelectionPng
} from "#src/clipboard/selectionImage.ts";

// CONSTANTS
const kLowAlphaPixels = [
  200, 100, 50, 3,
  0, 0, 0, 0
];

test("decodeRasterBlob converts the codec's exact samples to RGBA8 colors", async(t) => {
  t.after(() => {
    Reflect.deleteProperty(globalThis, "ImageDecoder");
    Reflect.deleteProperty(globalThis, "createImageBitmap");
  });
  Object.assign(globalThis, {
    ImageDecoder: class {
      completed = Promise.resolve();
      close = (): void => undefined;
      decode = async() => {
        return {
          image: {
            codedWidth: 2,
            codedHeight: 1,
            allocationSize: () => kLowAlphaPixels.length,
            copyTo: async(buffer: Uint8ClampedArray) => buffer.set(kLowAlphaPixels),
            close: () => undefined
          }
        };
      };
    },
    createImageBitmap: async() => Object.assign(
      document.createElement("canvas"),
      { width: 2, height: 1, close: () => undefined }
    )
  });

  assert.deepEqual(
    await decodeRasterBlob(new Blob(["png"], { type: "image/png" })),
    {
      width: 2,
      height: 1,
      pixels: [
        { r: 200, g: 100, b: 50, a: 3 },
        { r: 0, g: 0, b: 0, a: 0 }
      ]
    }
  );
});

test("encodeSelectionPng writes low-alpha pixels exactly, with masked ones at alpha 0", async() => {
  const blob = await encodeSelectionPng({
    rect: { x: 0, y: 0, width: 2, height: 1 },
    pixels: [
      { r: 200, g: 100, b: 50, a: 3 },
      { r: 10, g: 20, b: 30, a: 255 }
    ],
    mask: [true, false]
  });
  const decoded = await decodePng(
    new Uint8Array(await blob.arrayBuffer())
  );

  assert.equal(blob.type, "image/png");
  assert.deepEqual([decoded.width, decoded.height], [2, 1]);
  assert.deepEqual(
    [...decoded.data],
    [200, 100, 50, 3, 10, 20, 30, 0]
  );
});
