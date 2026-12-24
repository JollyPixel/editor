// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { deflateSync } from "node:zlib";

// Import Internal Dependencies
import { decodePng } from "#src/index.ts";
import {
  chunk,
  header,
  idat,
  png,
  rejectsPng
} from "../fixtures/png.ts";

// CONSTANTS
const kSplitData = deflateSync(Buffer.from([0, 9, 8, 7]));

describe("decodePng", () => {
  const decoded: [name: string, payload: Uint8Array, size: number[], pixels: number[]][] = [
    [
      "truecolor with alpha, ignoring bytes past the last scanline",
      png(header(2, 2, 6), idat([
        0, 255, 0, 0, 255, 0, 255, 0, 128,
        0, 0, 0, 255, 255, 10, 20, 30, 40,
        0, 1, 2, 3
      ])),
      [2, 2],
      [
        255, 0, 0, 255, 0, 255, 0, 128,
        0, 0, 255, 255, 10, 20, 30, 40
      ]
    ],
    [
      "truecolor behind the Sub, Up, Average and Paeth filters",
      png(header(2, 4, 2), idat([
        1, 10, 20, 30, 5, 5, 5,
        2, 1, 1, 1, 1, 1, 1,
        3, 0, 0, 0, 0, 0, 0,
        4, 5, 0, 246, 1, 2, 3
      ])),
      [2, 4],
      [
        10, 20, 30, 255, 15, 25, 35, 255,
        11, 21, 31, 255, 16, 26, 36, 255,
        5, 10, 15, 255, 10, 18, 25, 255,
        10, 10, 5, 255, 11, 20, 18, 255
      ]
    ],
    [
      "indexed color through its palette and transparency, opaque black past them",
      png(
        header(3, 1, 3),
        chunk("PLTE", Buffer.from([1, 2, 3, 4, 5, 6])),
        chunk("tRNS", Buffer.from([64])),
        idat([0, 0, 1, 200])
      ),
      [3, 1],
      [1, 2, 3, 64, 4, 5, 6, 255, 0, 0, 0, 255]
    ],
    [
      "indexed color without transparency",
      png(header(1, 1, 3), chunk("PLTE", Buffer.from([1, 2, 3])), idat([0, 0])),
      [1, 1],
      [1, 2, 3, 255]
    ],
    ["grayscale", png(header(2, 1, 0), idat([0, 10, 20])), [2, 1], [10, 10, 10, 255, 20, 20, 20, 255]],
    ["grayscale with alpha", png(header(1, 1, 4), idat([0, 10, 1])), [1, 1], [10, 10, 10, 1]],
    [
      "image data split across several IDAT chunks, in a view of a larger buffer, up to IEND",
      Buffer.concat([Buffer.alloc(3), png(
        header(1, 1, 2),
        chunk("IDAT", kSplitData.subarray(0, 3)),
        chunk("IDAT", kSplitData.subarray(3))
      ), header(0, 0, 0)]).subarray(3),
      [1, 1],
      [9, 8, 7, 255]
    ]
  ];
  for (const [name, payload, [width, height], pixels] of decoded) {
    it(`decodes ${name}`, async() => {
      assert.deepEqual(await decodePng(payload), {
        width,
        height,
        data: Uint8ClampedArray.from(pixels)
      });
    });
  }

  const rejected: [name: string, payload: Uint8Array, message: RegExp][] = [
    ["a payload without the PNG signature", new Uint8Array(16), /not a PNG/],
    ["a missing IHDR chunk", png(idat([0, 0])), /no IHDR chunk/],
    ["a truncated IHDR chunk", png(chunk("IHDR", Buffer.alloc(12))), /IHDR chunk is truncated/],
    ["a 16-bit image", png(header(1, 1, 6, { bitDepth: 16 })), /only 8-bit images are supported, got 16-bit/],
    ["a bit depth PNG does not define", png(header(1, 1, 0, { bitDepth: 3 })), /unknown bit depth 3/],
    ["a color type PNG does not define", png(header(1, 1, 5)), /unsupported color type 5/],
    ["an interlaced image", png(header(1, 1, 6, { interlace: 1 })), /interlaced/],
    ["a zero-width image", png(header(0, 1, 6)), /dimensions must be positive, got 0x1/],
    ["a zero-height image", png(header(1, 0, 6)), /dimensions must be positive, got 1x0/],
    ["an indexed image without a palette", png(header(1, 1, 3), idat([0, 0])), /no PLTE chunk/],
    ["an unknown scanline filter", png(header(1, 1, 6), idat([5, 0, 0, 0, 0])), /unknown scanline filter 5/],
    ["data shorter than its scanlines", png(header(2, 1, 6), idat([0, 1, 2, 3])), /image data is truncated/],
    ["sides the data cannot fill", png(header(65_535, 65_535, 6), idat([0])), /image data is truncated/]
  ];
  for (const [name, payload, message] of rejected) {
    it(`rejects ${name}`, () => rejectsPng(() => decodePng(payload), message));
  }

  it("rejects a side past maxSide before inflating its data", async() => {
    const tall = png(header(1, 5, 6), chunk("IDAT", Buffer.from("not deflate")));
    const fitting = png(header(1, 4, 0), idat([0, 1, 0, 2, 0, 3, 0, 4]));

    await rejectsPng(() => decodePng(tall, { maxSide: 4 }), /sides stop at 4 pixels, got 1x5/);
    assert.equal((await decodePng(fitting, { maxSide: 4 })).height, 4);
  });
});
