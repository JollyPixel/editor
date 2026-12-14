// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { deflateSync } from "node:zlib";

// Import Internal Dependencies
import { decodeGrayPng } from "#src/png/decodeGrayPng.ts";
import {
  chunk,
  header,
  png
} from "../fixtures/png.ts";

function grayPng(
  width: number,
  height: number,
  colorType: number,
  scanlines: readonly number[],
  bitDepth = 8
): Uint8Array<ArrayBuffer> {
  return png([
    header(width, height, colorType, { bitDepth }),
    chunk("IDAT", deflateSync(Buffer.from(scanlines)))
  ]);
}

describe("decodeGrayPng", () => {
  it("reads 16-bit samples big-endian", async() => {
    const image = await decodeGrayPng(grayPng(2, 1, 0, [0, 0x01, 0x02, 0xFF, 0xFE], 16));

    assert.deepEqual([image.width, image.height, image.depth], [2, 1, 16]);
    assert.deepEqual([...image.samples], [0x0102, 0xFFFE]);
  });

  it("reverses every scanline filter", async() => {
    const image = await decodeGrayPng(grayPng(2, 5, 0, [
      0, 10, 20,
      1, 5, 5,
      2, 1, 1,
      3, 2, 2,
      4, 1, 1
    ]));

    assert.equal(image.depth, 8);
    assert.deepEqual([...image.samples], [
      10, 20,
      5, 10,
      6, 11,
      5, 10,
      6, 11
    ]);
  });

  it("reverses filters across the two bytes of a 16-bit sample", async() => {
    const image = await decodeGrayPng(grayPng(2, 1, 0, [1, 0x01, 0x02, 0x02, 0x02], 16));

    assert.deepEqual([...image.samples], [0x0102, 0x0304]);
  });

  it("reads the red channel of a color image and ignores alpha", async() => {
    const truecolor = await decodeGrayPng(grayPng(2, 1, 6, [0, 40, 1, 2, 255, 80, 3, 4, 0]));
    const grayAlpha = await decodeGrayPng(grayPng(2, 1, 4, [0, 7, 0, 9, 255]));

    assert.deepEqual([...truecolor.samples], [40, 80]);
    assert.deepEqual([...grayAlpha.samples], [7, 9]);
  });

  describe("rejects", () => {
    const cases = [
      {
        name: "a payload without the PNG signature",
        payload: new Uint8Array(16),
        message: /not a PNG/
      },
      {
        name: "an indexed image",
        payload: grayPng(1, 1, 3, [0, 0]),
        message: /indexed-color images are not supported/
      },
      {
        name: "a 4-bit image",
        payload: grayPng(1, 1, 0, [0, 0], 4),
        message: /only 8- and 16-bit images/
      },
      {
        name: "an interlaced image",
        payload: png([
          header(1, 1, 0, { interlace: 1 }),
          chunk("IDAT", deflateSync(Buffer.alloc(2)))
        ]),
        message: /interlaced/
      },
      {
        name: "image data shorter than its scanlines",
        payload: grayPng(1, 2, 0, [0, 0]),
        message: /image data is truncated/
      }
    ];

    for (const { name, payload, message } of cases) {
      it(name, async() => {
        await assert.rejects(
          () => decodeGrayPng(payload),
          {
            name: "InvalidPngError",
            message
          }
        );
      });
    }

    it("a side past maxSide, before inflating its data", async() => {
      const payload = png([
        header(5, 1, 0),
        chunk("IDAT", Buffer.from("not deflate"))
      ]);

      await assert.rejects(
        () => decodeGrayPng(payload, { maxSide: 4 }),
        {
          name: "InvalidPngError",
          message: /sides stop at 4 pixels, got 5x1/
        }
      );
    });
  });
});
