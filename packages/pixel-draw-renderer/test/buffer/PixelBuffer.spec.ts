// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PixelBuffer,
  type PixelBufferOptions
} from "#src/buffer/PixelBuffer.ts";
import {
  BLUE,
  RED,
  TRANSPARENT,
  WHITE,
  rgba
} from "../helpers/colors.ts";

// CONSTANTS
const kMaxSize = 32;
const kColor = { r: 12, g: 34, b: 56, a: 78 };

function createBuffer(
  options: Partial<PixelBufferOptions> = {}
): PixelBuffer {
  return new PixelBuffer({
    size: { x: 4, y: 4 },
    maxSize: kMaxSize,
    ...options
  });
}

describe("PixelBuffer", () => {
  test("fills every pixel with the default color, opaque white unless given", () => {
    const size = { x: 3, y: 2 };

    for (const [defaultColor, expected] of [
      [undefined, [255, 255, 255, 255]],
      [kColor, [12, 34, 56, 78]],
      ["#ff000080", [255, 0, 0, 128]]
    ] as const) {
      const buffer = createBuffer({ size, defaultColor });

      assert.deepEqual(buffer.size(), size);
      assert.deepEqual(
        [...buffer.pixels()],
        Array.from({ length: 6 }, () => expected).flat()
      );
    }
  });

  test("rejects invalid maximum sizes and dimensions", () => {
    for (const options of [
      { maxSize: 0 },
      { maxSize: 1.5 },
      { size: { x: kMaxSize + 1, y: 1 } },
      { size: { x: 1, y: kMaxSize + 1 } },
      { size: { x: 1.5, y: 1 } },
      { size: { x: 1, y: 0 } }
    ]) {
      assert.throws(
        () => createBuffer(options),
        RangeError,
        JSON.stringify(options)
      );
    }
  });

  test("pixels() is a live view", () => {
    const buffer = createBuffer();

    buffer.pixels().set([1, 2, 3, 4], 0);

    assert.deepEqual(buffer.samplePixel(0, 0), [1, 2, 3, 4]);
  });

  test("draws any iterable of positions and samples them back", () => {
    const buffer = createBuffer();

    buffer.drawPixels(
      new Set([{ x: 1, y: 1 }, { x: 2, y: 3 }]),
      kColor
    );

    assert.deepEqual(buffer.samplePixel(1, 1), rgba(kColor));
    assert.deepEqual(buffer.samplePixel(2, 3), rgba(kColor));
    assert.deepEqual(buffer.samplePixel(3, 3), rgba(WHITE));
  });

  test("ignores invalid positions on write and reads them as transparent", () => {
    const buffer = createBuffer();
    const invalid = [
      { x: -1, y: 1 },
      { x: 4, y: 0 },
      { x: 0, y: -1 },
      { x: 0, y: 4 },
      { x: 0.5, y: 0 },
      { x: 0, y: 0.5 }
    ];

    buffer.drawPixels(invalid, RED);

    assert.ok(buffer.pixels().every((byte) => byte === 255));
    for (const { x, y } of invalid) {
      assert.deepEqual(buffer.samplePixel(x, y), [0, 0, 0, 0], `${x},${y}`);
    }
    assert.deepEqual(
      buffer.samplePixels([{ x: 1, y: 1 }, ...invalid]),
      [WHITE, ...invalid.map(() => TRANSPARENT)]
    );
  });

  test("drawColorGroups writes each group's positions with its color", () => {
    const buffer = createBuffer();

    buffer.drawColorGroups([
      {
        color: RED,
        positions: [{ x: 0, y: 0 }, { x: 1, y: 0 }]
      },
      {
        color: BLUE,
        positions: [{ x: 3, y: 3 }]
      }
    ]);

    assert.deepEqual(
      buffer.samplePixels([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 3, y: 3 },
        { x: 2, y: 2 }
      ]),
      [RED, RED, BLUE, WHITE]
    );
  });

  test("findPositions scans every pixel for the exact color, within the mask", () => {
    const buffer = createBuffer({ size: { x: 3, y: 2 } });
    const positions = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }];
    buffer.drawPixels(positions, RED);

    assert.deepEqual(buffer.findPositions(RED), positions);
    assert.deepEqual(
      buffer.findPositions(RED, Uint8Array.from([0, 1, 1, 1, 1, 1])),
      positions.slice(1)
    );
    for (const channel of ["r", "g", "b", "a"] as const) {
      assert.deepEqual(
        buffer.findPositions({ ...RED, [channel]: 7 }),
        [],
        channel
      );
    }
  });

  describe("drawMaskedRegion", () => {
    test("writes only the masked cells", () => {
      const buffer = createBuffer();

      buffer.drawMaskedRegion(
        { x: 1, y: 1, width: 2, height: 1 },
        [kColor, BLUE],
        [true, false]
      );

      assert.deepEqual(buffer.samplePixel(1, 1), rgba(kColor));
      assert.deepEqual(buffer.samplePixel(2, 1), rgba(WHITE));
    });

    test("keeps the source aligned when clipped on any edge", () => {
      const cells = Array.from({ length: 9 }, (_, r) => {
        return { r, g: 0, b: 0, a: 255 };
      });

      for (const [x, y, expected] of [
        [-1, -1, [4, 255, 255, 8]],
        [1, 1, [255, 255, 255, 0]]
      ] as const) {
        const buffer = createBuffer({ size: { x: 2, y: 2 } });
        buffer.drawMaskedRegion(
          { x, y, width: 3, height: 3 },
          cells,
          cells.map((_, index) => index % 4 === 0)
        );

        assert.deepEqual(
          [0, 4, 8, 12].map((index) => buffer.pixels()[index]),
          expected
        );
      }
    });
  });

  test("hasTransparency reports any non-opaque or out-of-bounds pixel of the rect", () => {
    const buffer = createBuffer();
    buffer.drawPixels([{ x: 0, y: 0 }], TRANSPARENT);
    buffer.drawPixels([{ x: 3, y: 1 }], { ...RED, a: 254 });

    for (const [x, y, width, height, expected] of [
      [1, 1, 2, 2, false],
      [0, 0, 2, 2, true],
      [2, 0, 2, 2, true],
      [2, 2, 4, 1, true],
      [0, 0, 0, 0, false]
    ] as const) {
      assert.equal(
        buffer.hasTransparency({ x, y, width, height }),
        expected,
        `${width}x${height} at ${x},${y}`
      );
    }
  });

  describe("resize", () => {
    test("keeps committed pixels through a shrink and fills new ones with the default color", () => {
      const buffer = createBuffer({
        size: { x: 6, y: 4 },
        defaultColor: kColor
      });
      buffer.drawPixels([{ x: 5, y: 3 }], RED);
      buffer.copyToMaster();
      buffer.drawPixels([{ x: 0, y: 0 }], BLUE);

      buffer.resize({ x: 2, y: 2 });
      assert.deepEqual(buffer.size(), { x: 2, y: 2 });
      assert.deepEqual(
        buffer.samplePixel(0, 0),
        rgba(kColor),
        "uncommitted pixels are dropped"
      );

      buffer.resize({ x: 8, y: 5 });
      assert.deepEqual(buffer.samplePixel(5, 3), rgba(RED));
      assert.deepEqual(buffer.samplePixel(7, 4), rgba(kColor));
    });

    test("rejects dimensions larger than maxSize", () => {
      const buffer = createBuffer();

      assert.throws(
        () => buffer.resize({ x: kMaxSize + 1, y: 4 }),
        RangeError
      );
      assert.deepEqual(buffer.size(), { x: 4, y: 4 });
    });
  });

  test("replacePixels pads short data and replaces what later resizes restore", () => {
    const buffer = createBuffer();
    buffer.drawPixels([{ x: 3, y: 3 }], RED);
    buffer.copyToMaster();

    buffer.replacePixels(
      new Uint8ClampedArray([1, 2, 3, 4]),
      { x: 2, y: 2 }
    );
    assert.deepEqual(buffer.size(), { x: 2, y: 2 });
    assert.deepEqual(
      [...buffer.pixels()],
      [1, 2, 3, 4, ...Array.from({ length: 12 }, () => 0)]
    );

    buffer.resize({ x: 4, y: 4 });
    assert.deepEqual(buffer.samplePixel(0, 0), [1, 2, 3, 4]);
    assert.deepEqual(buffer.samplePixel(3, 3), [0, 0, 0, 0]);
  });
});
