// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  crc32,
  deflateSync
} from "node:zlib";

// Import Internal Dependencies
import { decodeHeightmapPng } from "#src/index.ts";

// CONSTANTS
const kSignature = [137, 80, 78, 71, 13, 10, 26, 10];

function chunk(
  type: string,
  content: Uint8Array
): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), content]);
  const framed = Buffer.alloc(body.length + 8);
  framed.writeUInt32BE(content.length, 0);
  body.copy(framed, 4);
  framed.writeUInt32BE(crc32(body), framed.length - 4);

  return framed;
}

function grayPng(
  width: number,
  height: number,
  data: Uint8Array
): Uint8Array {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;

  return Buffer.concat([
    Buffer.from(kSignature),
    chunk("IHDR", ihdr),
    chunk("IDAT", data),
    chunk("IEND", new Uint8Array(0))
  ]);
}

describe("decodeHeightmapPng", () => {
  test("reads a heightmap 16385 pixels wide", async() => {
    const image = await decodeHeightmapPng(grayPng(16385, 1, deflateSync(Buffer.alloc(16386))));

    assert.deepEqual([image.width, image.height, image.depth], [16385, 1, 8]);
  });

  test("names what a heightmap PNG must be when it refuses one", async() => {
    const refused = [
      { name: "not a PNG", bytes: new Uint8Array(32) },
      { name: "a side past 16385 pixels", bytes: grayPng(16386, 1, deflateSync(Buffer.alloc(16387))) }
    ];

    for (const { name, bytes } of refused) {
      await assert.rejects(decodeHeightmapPng(bytes), {
        name: "InvalidImageError",
        message: /^Invalid PNG: .+ Use a grayscale or color PNG of 8 or 16 bits, up to 16385 pixels a side\.$/
      }, name);
    }
  });

  test("calls undecompressable image data corrupt", async() => {
    await assert.rejects(decodeHeightmapPng(grayPng(1, 1, Uint8Array.of(1, 2, 3))), {
      name: "InvalidImageError",
      message: "The PNG's image data is corrupt."
    });
  });
});
