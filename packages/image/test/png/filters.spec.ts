// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  adaptiveFilter,
  filterScanlines,
  fixedFilter,
  unfilterScanlines,
  FILTER_TYPES,
  type FilterType
} from "#src/png/filters.ts";

// CONSTANTS
const kExtremes = [0, 1, 2, 127, 128, 129, 254, 255];
const kHeight = 6;

function referencePaeth(
  left: number,
  up: number,
  upLeft: number
): number {
  const estimate = left + up - upLeft;
  const [distanceLeft, distanceUp, distanceUpLeft] = [left, up, upLeft].map(
    (value) => Math.abs(estimate - value)
  );
  if (distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft) {
    return left;
  }

  return distanceUp <= distanceUpLeft ? up : upLeft;
}

function referenceFilter(
  samples: Uint8ClampedArray,
  stride: number,
  bytesPerPixel: number,
  filterAt: (row: number) => FilterType
): number[] {
  return Array.from({ length: samples.length / stride }, (_, y) => {
    const filtered = Array.from(samples.subarray(y * stride, (y + 1) * stride), (sample, x) => {
      const at = y * stride + x;
      const left = x < bytesPerPixel ? 0 : samples[at - bytesPerPixel];
      const up = samples[at - stride] ?? 0;
      const upLeft = x < bytesPerPixel ? 0 : samples[at - stride - bytesPerPixel] ?? 0;
      const predictors = [0, left, up, Math.floor((left + up) / 2), referencePaeth(left, up, upLeft)];

      return (sample - predictors[filterAt(y)] + 256) % 256;
    });

    return [filterAt(y), ...filtered];
  }).flat();
}

describe("adaptiveFilter", () => {
  const cases: [reason: string, filter: FilterType, above: number[], row: number[]][] = [
    ["None for samples already near zero", 0, [0, 0, 0, 0], [0, 3, 0, 3]],
    ["Sub for a row that repeats horizontally", 1, [0, 0, 0, 0], [90, 90, 90, 90]],
    ["Up for a row identical to the one above", 2, [10, 90, 200, 70], [10, 90, 200, 70]],
    ["Average for the midpoints of both neighbours", 3, [50, 100, 150, 200], [0, 50, 100, 150]],
    ["Paeth when neither neighbour alone predicts well", 4, [146, 159, 245, 212], [162, 149, 176, 185]]
  ];
  for (const [reason, filter, above, row] of cases) {
    it(`picks ${reason}`, () => {
      const chosen = adaptiveFilter(
        Uint8ClampedArray.from(row),
        Uint8ClampedArray.from(above),
        1,
        new Uint8Array(row.length)
      );

      assert.equal(chosen, filter);
    });
  }
});

describe("filterScanlines and unfilterScanlines", () => {
  for (const [bytesPerPixel, width] of [[1, 13], [2, 6], [3, 5], [3, 4], [4, 7]]) {
    const stride = width * bytesPerPixel;
    const samples = Uint8ClampedArray.from(
      { length: stride * kHeight },
      (_, index) => kExtremes[(index * 7 + (index >> 3)) % kExtremes.length]
    );
    const strategies: [name: string, filterAt: (row: number) => FilterType][] = [
      ...FILTER_TYPES.map((filter): [string, () => FilterType] => [`filter ${filter}`, () => filter]),
      ["mixed filters", (row) => FILTER_TYPES[row % FILTER_TYPES.length]]
    ];

    for (const [name, filterAt] of strategies) {
      it(`apply and reverse ${name} as specified (${bytesPerPixel} B/px, width ${width})`, () => {
        let row = 0;
        const filtered = filterScanlines(
          samples,
          width,
          kHeight,
          bytesPerPixel,
          (...args) => fixedFilter(filterAt(row++))(...args)
        );

        assert.deepEqual([...filtered], referenceFilter(samples, stride, bytesPerPixel, filterAt));
        assert.deepEqual(
          [...unfilterScanlines(filtered, width, kHeight, bytesPerPixel)],
          [...samples]
        );
      });
    }
  }

  it("break Paeth ties in the order left, up, up-left", () => {
    const values = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 250, 253, 255];

    for (const left of values) {
      for (const up of values) {
        for (const upLeft of values) {
          const samples = Uint8ClampedArray.of(upLeft, up, left, 0);
          const filtered = filterScanlines(samples, 2, 2, 1, fixedFilter(4));

          assert.equal(
            filtered[5],
            (256 - referencePaeth(left, up, upLeft)) % 256,
            `left ${left}, up ${up}, up-left ${upLeft}`
          );
          assert.equal(unfilterScanlines(filtered, 2, 2, 1)[3], 0);
        }
      }
    }
  });
});
