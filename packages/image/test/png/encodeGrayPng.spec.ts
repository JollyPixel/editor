// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";

// Import Internal Dependencies
import {
  decodeGrayPng,
  encodeGrayPng,
  type GrayDepth
} from "#src/index.ts";
import { parsePng, rejectsPng } from "../fixtures/png.ts";

describe("encodeGrayPng", () => {
  for (const depth of [8, 16] as const) {
    it(`keeps every ${depth}-bit sample through a round trip, filtering adaptively by default`, async() => {
      const top = (2 ** depth) - 1;
      const image = {
        width: 3,
        height: 2,
        depth,
        samples: Uint16Array.of(90, 90, 90, top, top - 1, 0)
      };
      const bytes = await encodeGrayPng(image);

      assert.deepEqual(await decodeGrayPng(bytes), image);
      assert.deepEqual(bytes, await encodeGrayPng(image, { filter: "adaptive" }));
      assert.notDeepEqual(bytes, await encodeGrayPng(image, { filter: "none" }));
    });
  }

  it("writes 16-bit grayscale samples big-endian behind each row's filter", async() => {
    const bytes = await encodeGrayPng(
      { width: 2, height: 1, depth: 16, samples: Uint16Array.of(0x0102, 0x0304) },
      { filter: "sub" }
    );
    const [[, ihdr], [, data]] = parsePng(bytes);

    assert.deepEqual([...ihdr], [0, 0, 0, 2, 0, 0, 0, 1, 16, 0, 0, 0, 0]);
    assert.deepEqual([...inflateSync(data)], [1, 0x01, 0x02, 0x02, 0x02]);
  });

  const rejected: [name: string, width: number, depth: number, samples: number[], message: RegExp][] = [
    ["a sample count unlike its size", 2, 8, [0, 0, 0], /expected 2 samples for a 2x1 image, got 3/],
    ["an 8-bit sample above 255", 1, 8, [256], /8-bit samples stop at 255, got 256/],
    ["a depth other than 8 or 16", 1, 4, [0], /depth must be 8 or 16, got 4/],
    ["non-positive dimensions", 0, 8, [], /dimensions must be positive/]
  ];
  for (const [name, width, depth, samples, message] of rejected) {
    it(`rejects ${name}`, () => rejectsPng(
      () => encodeGrayPng({
        width,
        height: 1,
        depth: depth as GrayDepth,
        samples: Uint16Array.from(samples)
      }),
      message
    ));
  }
});
