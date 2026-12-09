// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { GpuEngineSamples } from "../../src/session/GpuEngineSamples.ts";

// CONSTANTS
const kHeader = [
  "\"(PDH-CSV 4.0)\"",
  "\"\\\\HOST\\GPU Engine(pid_42_luid_0x0_0x1_phys_0_eng_0_engtype_3D)\\Running Time\"",
  "\"\\\\HOST\\GPU Engine(pid_42_luid_0x0_0x1_phys_0_eng_1_engtype_3D)\\Running Time\"",
  "\"\\\\HOST\\GPU Engine(pid_42_luid_0x0_0x1_phys_0_eng_2_engtype_Copy)\\Running Time\"",
  "\"\\\\HOST\\GPU Engine(pid_42_luid_0x0_0x1_phys_0_eng_3_engtype_)\\Running Time\""
].join(",");

function row(
  timestamp: string,
  values: number[]
): string {
  return [timestamp, ...values.map(String)].map((cell) => `"${cell}"`).join(",");
}

describe("GpuEngineSamples", () => {
  test("sums each engine type's running time between the first and last sample", () => {
    const samples = GpuEngineSamples.parse([
      "",
      kHeader,
      row("12/09/2026 12:11:27.500", [1_000_000, 500, 10, 7]),
      row("12/09/2026 12:11:28.500", [1_050_000, 600, 10, 7]),
      row("12/09/2026 12:11:29.500", [1_100_000, 700, 2_010, 7]),
      "Exiting, please wait..."
    ].join("\r\n"));

    assert.equal(samples.count, 3);
    assert.deepEqual(samples.usage(), {
      windowMs: 2_000,
      busyMs: {
        "3D": 10.02,
        Copy: 0.2
      }
    });
  });

  test("has no usage before a second sample", () => {
    const samples = GpuEngineSamples.parse([
      kHeader,
      row("12/09/2026 23:59:59.900", [1, 1, 1, 1])
    ].join("\n"));

    assert.equal(samples.usage(), null);
  });

  test("reads nothing from output without a header", () => {
    assert.equal(GpuEngineSamples.parse("Error: No valid counters.").count, 0);
  });
});
