// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { inflateSync } from "node:zlib";

// Import Internal Dependencies
import { encodeGrayPng } from "#src/png/encodeGrayPng.ts";
import { decodeGrayPng } from "#src/png/decodeGrayPng.ts";
import type {
  GrayDepth,
  GrayImage
} from "#src/types.ts";

function chunkData(
  bytes: Uint8Array,
  type: string
): Buffer {
  const buffer = Buffer.from(bytes);
  const start = buffer.indexOf(type, 8, "ascii");

  return buffer.subarray(start + 4, start + 4 + buffer.readUInt32BE(start - 4));
}

interface RejectedImage {
  name: string;
  source: GrayImage;
  message: RegExp;
}

describe("encodeGrayPng", () => {
  for (const depth of [8, 16] as const) {
    it(`keeps every ${depth}-bit sample through a round trip`, async() => {
      const top = depth === 16 ? 0xFFFF : 0xFF;
      const samples = Uint16Array.of(0, top, 1, top - 1, 300 % top, 7);
      const image = await decodeGrayPng(await encodeGrayPng({ width: 3, height: 2, depth, samples }));

      assert.deepEqual([image.width, image.height, image.depth], [3, 2, depth]);
      assert.deepEqual(image.samples, samples);
    });
  }

  it("declares a grayscale image of the sample depth", async() => {
    const ihdr = chunkData(
      await encodeGrayPng({ width: 3, height: 5, depth: 16, samples: new Uint16Array(15) }),
      "IHDR"
    );

    assert.deepEqual(
      [ihdr.readUInt32BE(0), ihdr.readUInt32BE(4), ihdr[8], ihdr[9], ihdr[12]],
      [3, 5, 16, 0, 0]
    );
  });

  it("writes 16-bit samples big-endian behind each row's filter", async() => {
    const bytes = await encodeGrayPng(
      { width: 2, height: 1, depth: 16, samples: Uint16Array.of(0x0102, 0x0304) },
      { filter: "sub" }
    );

    assert.deepEqual([...inflateSync(chunkData(bytes, "IDAT"))], [1, 0x01, 0x02, 0x02, 0x02]);
  });

  describe("rejects", () => {
    const cases: RejectedImage[] = [
      {
        name: "a sample count that disagrees with width * height",
        source: { width: 2, height: 2, depth: 8, samples: new Uint16Array(3) },
        message: /expected 4 samples/
      },
      {
        name: "an 8-bit sample above 255",
        source: { width: 1, height: 1, depth: 8, samples: Uint16Array.of(256) },
        message: /8-bit samples stop at 255, got 256/
      },
      {
        name: "a depth other than 8 or 16",
        source: { width: 1, height: 1, depth: 4 as GrayDepth, samples: new Uint16Array(1) },
        message: /depth must be 8 or 16, got 4/
      },
      {
        name: "non-positive dimensions",
        source: { width: 0, height: 1, depth: 8, samples: new Uint16Array(0) },
        message: /dimensions must be positive/
      }
    ];

    for (const { name, source, message } of cases) {
      it(name, async() => {
        await assert.rejects(
          () => encodeGrayPng(source),
          {
            name: "InvalidPngError",
            message
          }
        );
      });
    }
  });
});
