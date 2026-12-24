// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  clamp,
  formatBytes,
  formatClock,
  formatCount,
  formatDecimal,
  formatInteger,
  formatMilliseconds,
  formatPercent,
  roundTo,
  wrap
} from "#src/index.ts";

describe("number", () => {
  test("clamp keeps a value inside [min, max]", () => {
    assert.equal(clamp(-1, 0, 10), 0);
    assert.equal(clamp(5, 0, 10), 5);
    assert.equal(clamp(11, 0, 10), 10);
  });

  test("wrap maps any value into [0, length)", () => {
    assert.equal(wrap(-1, 4), 3);
    assert.equal(wrap(-4, 4), 0);
    assert.equal(wrap(6, 4), 2);
  });

  test("roundTo rounds ties away from zero, never to negative zero", () => {
    assert.equal(roundTo(1.23456, 2), 1.23);
    assert.equal(roundTo(1.235, 0), 1);
    assert.equal(roundTo(0.1 + 0.2, 6), 0.3);
    assert.equal(roundTo(0.125, 2), 0.13);
    assert.equal(roundTo(-0.125, 2), -0.13);
    assert.equal(roundTo(-0.0001, 2), 0);
  });

  test("formatBytes picks the largest unit up to TiB", () => {
    for (const [bytes, expected] of [
      [0, "0 B"],
      [1023.4, "1023 B"],
      [1024, "1 KiB"],
      [1536, "1.5 KiB"],
      [48.2 * 1024 * 1024, "48.2 MiB"],
      [2 ** 50, "1024 TiB"]
    ] as const) {
      assert.equal(formatBytes(bytes), expected);
    }
  });

  test("formatInteger rounds without grouping thousands", () => {
    assert.equal(formatInteger(1234.6), "1235");
  });

  test("formatCount rounds, groups thousands and agrees the unit", () => {
    assert.equal(formatCount(1234.6), "1,235");
    assert.equal(formatCount(1, "voxel"), "1 voxel");
    assert.equal(formatCount(0, "voxel"), "0 voxels");
    assert.equal(formatCount(2, "person", "people"), "2 people");
  });

  test("formatDecimal keeps one decimal by default", () => {
    assert.equal(formatDecimal(1.26), "1.3");
    assert.equal(formatDecimal(4), "4.0");
    assert.equal(formatDecimal(1.2345, 3), "1.234");
    assert.equal(formatDecimal(1.5, 0), "2");
    assert.equal(formatMilliseconds(16.666), "16.7 ms");
    assert.equal(formatPercent(33.333), "33.3 %");
  });

  test("formatClock shows whole minutes and padded seconds", () => {
    assert.equal(formatClock(7_900), "0:07");
    assert.equal(formatClock(750_000), "12:30");
    assert.equal(formatClock(-5), "0:00");
  });
});
