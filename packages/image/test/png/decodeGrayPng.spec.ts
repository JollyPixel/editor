// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";

// Import Internal Dependencies
import { decodeGrayPng } from "#src/index.ts";
import {
  chunk,
  header,
  idat,
  png,
  rejectsPng
} from "../fixtures/png.ts";

describe("decodeGrayPng", () => {
  it("reads 16-bit samples big-endian, reversing filters across their two bytes", async() => {
    const image = await decodeGrayPng(png(
      header(2, 2, 0, { bitDepth: 16 }),
      idat([1, 0x01, 0x02, 0x02, 0x02, 0, 0xFF, 0xFE, 0, 1])
    ));

    assert.deepEqual(image, {
      width: 2,
      height: 2,
      depth: 16,
      samples: Uint16Array.of(0x0102, 0x0304, 0xFFFE, 1)
    });
  });

  it("reads the red channel of a color image and ignores alpha", async() => {
    const truecolor = await decodeGrayPng(png(header(2, 1, 6), idat([0, 40, 1, 2, 255, 80, 3, 4, 0])));
    const grayAlpha = await decodeGrayPng(png(header(2, 1, 4), idat([0, 7, 0, 9, 255])));

    assert.equal(truecolor.depth, 8);
    assert.deepEqual([...truecolor.samples], [40, 80]);
    assert.deepEqual([...grayAlpha.samples], [7, 9]);
  });

  it("rejects indexed images, other bit depths and sides past maxSide", async() => {
    const indexed = png(header(1, 1, 3), idat([0, 0]));
    const shallow = png(header(1, 1, 0, { bitDepth: 4 }), idat([0, 0]));
    const wide = png(header(5, 1, 0), chunk("IDAT", Buffer.from("not deflate")));

    await rejectsPng(() => decodeGrayPng(indexed), /indexed-color images are not supported/);
    await rejectsPng(() => decodeGrayPng(shallow), /only 8- and 16-bit images are supported, got 4-bit/);
    await rejectsPng(() => decodeGrayPng(wide, { maxSide: 4 }), /sides stop at 4 pixels, got 5x1/);
  });
});
