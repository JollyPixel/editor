// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { GpuEngineSamples } from "../../src/session/GpuEngineSamples.ts";

// CONSTANTS
const kHeader = row("(PDH-CSV 4.0)", ["3D", "3D", "Copy", "", "VideoDecode"].map(
  (type, index) => `\\\\HOST\\GPU Engine(pid_42_phys_0_eng_${index}_engtype_${type})\\Running Time`
));

describe("GpuEngineSamples", () => {
  test("sums each engine type's running time between the first and last sample", () => {
    const samples = GpuEngineSamples.parse([
      "",
      kHeader,
      row("12/09/2026 12:11:27.500", [1_000_000, 500, 10, 7, 7]),
      row("12/09/2026 12:11:28.500", [1_050_000, 600, 10, 7, 7]),
      row("12/09/2026 12:11:29.750", [1_100_000, 700, 2_010, 5_007, 7]),
      row("not a timestamp", [0, 0, 0, 0, 0]),
      "Exiting, please wait..."
    ].join("\r\n"));

    assert.equal(samples.count, 3);
    assert.deepEqual(samples.usage(), {
      windowMs: 2_250,
      busyMs: {
        "3D": 10.02,
        Copy: 0.2,
        other: 0.5
      }
    });
  });

  test("has no usage before a second sample", () => {
    for (const [csv, count] of [
      ["Error: No valid counters.", 0],
      [`${kHeader}\n${row("12/09/2026 23:59:59.900", [1, 1, 1, 1, 1])}`, 1]
    ] as const) {
      const samples = GpuEngineSamples.parse(csv);

      assert.equal(samples.count, count);
      assert.equal(samples.usage(), null);
    }
  });
});

function row(
  first: string,
  cells: (string | number)[]
): string {
  return [first, ...cells].map((cell) => `"${cell}"`).join(",");
}
