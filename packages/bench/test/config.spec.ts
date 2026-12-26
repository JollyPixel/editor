// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { BenchmarkConfig } from "../src/index.ts";

describe("BenchmarkConfig.fromEnvironment", () => {
  it("should fall back to the built-in defaults, for an empty variable too", () => {
    assert.deepEqual({ ...BenchmarkConfig.fromEnvironment({ BENCH_TIME_MS: "" }) }, {
      time: 500,
      iterations: 12,
      warmupTime: 100,
      warmupIterations: 3,
      batch: 100,
      format: "table",
      task: null,
      allocations: false
    });
  });

  it("should read every knob from the environment", () => {
    const config = BenchmarkConfig.fromEnvironment({
      BENCH_TIME_MS: "1200",
      BENCH_ITERATIONS: "40",
      BENCH_WARMUP_TIME_MS: "50",
      BENCH_WARMUP_ITERATIONS: "9",
      BENCH_BATCH: "25",
      BENCH_FORMAT: "json",
      BENCH_TASK: "isDown",
      BENCH_ALLOCATIONS: "1"
    });

    assert.deepEqual({ ...config }, {
      time: 1200,
      iterations: 40,
      warmupTime: 50,
      warmupIterations: 9,
      batch: 25,
      format: "json",
      task: "isDown",
      allocations: true
    });
    assert.equal(BenchmarkConfig.fromEnvironment({ BENCH_ALLOCATIONS: "0" }).allocations, false);
  });

  it("should reject a value it cannot read, naming the variable", () => {
    for (const [name, raw, expected] of [
      ["BENCH_ITERATIONS", "0", "a positive number"],
      ["BENCH_FORMAT", "csv", "one of table, json"],
      ["BENCH_ALLOCATIONS", "yes", "1, 0, true or false"]
    ]) {
      assert.throws(() => BenchmarkConfig.fromEnvironment({ [name]: raw }), {
        name: "BenchmarkError",
        message: `${name} expects ${expected}, got "${raw}"`
      });
    }
  });
});
