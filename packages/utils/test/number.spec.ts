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

describe("clamp", () => {
  test("keeps a value inside [min, max]", () => {
    assert.equal(clamp(-1, 0, 10), 0);
    assert.equal(clamp(5, 0, 10), 5);
    assert.equal(clamp(11, 0, 10), 10);
  });
});

describe("wrap", () => {
  test("maps any value into [0, length)", () => {
    assert.equal(wrap(-1, 4), 3);
    assert.equal(wrap(-4, 4), 0);
    assert.equal(wrap(6, 4), 2);
    assert.equal(wrap(-90, 360), 270);
  });
});

describe("roundTo", () => {
  test("rounds to the given number of decimals", () => {
    assert.equal(roundTo(1.23456, 2), 1.23);
    assert.equal(roundTo(1.235, 0), 1);
    assert.equal(roundTo(0.1 + 0.2, 6), 0.3);
  });

  test("rounds ties away from zero on both signs", () => {
    assert.equal(roundTo(0.125, 2), 0.13);
    assert.equal(roundTo(-0.125, 2), -0.13);
    assert.equal(roundTo(-1.5, 0), -2);
  });

  test("never returns negative zero", () => {
    assert.ok(Object.is(roundTo(-0.0001, 2), 0));
  });
});

describe("formatBytes", () => {
  for (const [bytes, expected] of [
    [0, "0 B"],
    [1023.4, "1023 B"],
    [1536, "1.5 KiB"],
    [48.2 * 1024 * 1024, "48.2 MiB"],
    [12 * 1024 * 1024, "12 MiB"],
    [2 ** 50, "1024 TiB"]
  ] as const) {
    test(`formats ${bytes} as "${expected}"`, () => {
      assert.equal(formatBytes(bytes), expected);
    });
  }
});

describe("formatInteger", () => {
  test("rounds without grouping thousands", () => {
    assert.equal(
      formatInteger(1234.6),
      "1235"
    );
  });
});

describe("formatCount", () => {
  test("rounds and groups thousands", () => {
    assert.equal(
      formatCount(1234.6),
      "1,235"
    );
  });

  test("appends the singular unit for exactly one", () => {
    assert.equal(formatCount(1, "voxel"), "1 voxel");
  });

  test("appends the plural unit otherwise", () => {
    assert.equal(formatCount(0, "voxel"), "0 voxels");
    assert.equal(formatCount(12345, "voxel"), "12,345 voxels");
  });

  test("honors an irregular plural", () => {
    assert.equal(formatCount(2, "person", "people"), "2 people");
  });
});

describe("formatDecimal", () => {
  test("keeps one decimal by default", () => {
    assert.equal(
      formatDecimal(1.26),
      "1.3"
    );
  });

  test("pads a whole number to one decimal", () => {
    assert.equal(
      formatDecimal(4),
      "4.0"
    );
  });

  test("honors an explicit decimals count", () => {
    assert.equal(
      formatDecimal(1.2345, 3),
      "1.234"
    );
    assert.equal(
      formatDecimal(1.5, 0),
      "2"
    );
  });
});

describe("formatMilliseconds", () => {
  test("keeps one decimal and the unit", () => {
    assert.equal(
      formatMilliseconds(16.666),
      "16.7 ms"
    );
  });

  test("pads a whole number to one decimal", () => {
    assert.equal(
      formatMilliseconds(2),
      "2.0 ms"
    );
  });
});

describe("formatPercent", () => {
  test("keeps one decimal and the unit", () => {
    assert.equal(
      formatPercent(33.333),
      "33.3 %"
    );
  });
});

describe("formatClock", () => {
  test("shows whole minutes and padded seconds", () => {
    assert.equal(formatClock(7_900), "0:07");
    assert.equal(formatClock(750_000), "12:30");
    assert.equal(formatClock(-5), "0:00");
  });
});
