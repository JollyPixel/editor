// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";

// Import Internal Dependencies
import {
  decodePng,
  encodePng,
  type DecodedImage,
  type PngFilter
} from "#src/index.ts";
import {
  parsePng,
  rejectsPng,
  FRAGILE_PIXELS
} from "../fixtures/png.ts";

function image(
  width: number,
  height: number,
  sampleAt: (index: number) => number = (index) => (index * 97) % 251
): DecodedImage {
  return {
    width,
    height,
    data: Uint8ClampedArray.from({ length: width * height * 4 }, (_, index) => sampleAt(index))
  };
}

describe("encodePng", () => {
  const preserved: [name: string, source: DecodedImage][] = [
    ["partial alpha, including alpha 3", image(2, 1, (index) => FRAGILE_PIXELS[index])],
    ["a 1x1 image", image(1, 1)],
    ["a non-square image", image(5, 3)],
    ["a large transparent image", image(256, 256, () => 0)]
  ];
  for (const [name, source] of preserved) {
    it(`preserves ${name} byte for byte`, async() => {
      assert.deepEqual(await decodePng(await encodePng(source)), source);
    });
  }

  it("writes an 8-bit truecolor-with-alpha IHDR, then IDAT and an empty IEND", async() => {
    const chunks = parsePng(await encodePng(image(3, 5)));

    assert.deepEqual(chunks.map(([type]) => type), ["IHDR", "IDAT", "IEND"]);
    assert.deepEqual([...chunks[0][1]], [0, 0, 0, 3, 0, 0, 0, 5, 8, 6, 0, 0, 0]);
    assert.equal(chunks[2][1].length, 0);
  });

  it("starts every scanline with the requested filter, chosen per row by default", async() => {
    const source = image(4, 3, (index) => (index < 16 ? 90 : (index * 97) % 251));
    const expected: [PngFilter | undefined, number[]][] = [
      ["none", [0, 0, 0]],
      ["sub", [1, 1, 1]],
      ["up", [2, 2, 2]],
      ["average", [3, 3, 3]],
      ["paeth", [4, 4, 4]],
      ["adaptive", [1, 0, 2]],
      [undefined, [1, 0, 2]]
    ];

    for (const [filter, types] of expected) {
      const bytes = await encodePng(source, { filter });
      const scanlines = inflateSync(parsePng(bytes)[1][1]);

      assert.deepEqual([0, 17, 34].map((start) => scanlines[start]), types, `filter ${filter}`);
      assert.deepEqual(await decodePng(bytes), source, `filter ${filter}`);
    }
  });

  it("rejects a data length that disagrees with width * height", () => rejectsPng(
    () => encodePng({ ...image(2, 1), height: 2 }),
    /expected 16 bytes for a 2x2 image, got 8/
  ));

  it("rejects dimensions PNG cannot store", async() => {
    for (const side of [0, -1, 1.5, 0x1_0000_0000]) {
      for (const [width, height] of [[side, 1], [1, side]]) {
        await rejectsPng(
          () => encodePng({ width, height, data: new Uint8ClampedArray(4) }),
          new RegExp(`dimensions must be positive 32-bit integers, got ${width}x${height}`)
        );
      }
    }
  });
});
