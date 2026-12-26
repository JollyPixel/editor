// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  spawnSync,
  type SpawnSyncReturns
} from "node:child_process";
import path from "node:path";
import {
  describe,
  it
} from "node:test";

// CONSTANTS
const kCli = path.join(import.meta.dirname, "../src/cli.ts");
const kFixtures = path.join(import.meta.dirname, "fixtures");
const kAlpha = "bench/alpha.bench.ts";
const kBroken = "bench/broken.bench.ts";
const kFailing = "bench/nested/Failing.bench.ts";

function runCli(
  ...args: string[]
): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [kCli, ...args], {
    cwd: kFixtures,
    encoding: "utf8"
  });
}

describe("jolly-bench", () => {
  it("should list the sorted bench files that the filters keep", () => {
    for (const [args, files] of [
      [[], [kAlpha, kBroken, kFailing]],
      [["ALPHA", "nested/"], [kAlpha, kFailing]],
      [["bench", "--ignore", "broken.bench.ts", "--ignore", "NESTED"], [kAlpha]],
      [["--pattern", "bench/*.bench.ts"], [kAlpha, kBroken]],
      [["--cwd", "bench", "--pattern", "nested/*"], ["nested/Failing.bench.ts"]]
    ]) {
      const { stdout } = runCli("--list", ...args);

      assert.deepEqual(stdout.trim().split("\n"), files, args.join(" "));
    }
  });

  it("should run the suites with the sampling flags and fail on a failed task", () => {
    const budget = "--json --time 1 --iterations 2 --warmup-time 3 --warmup-iterations 4".split(" ");
    const { status, stdout } = runCli("alpha", "failing", ...budget);
    const [alpha, failing] = stdout.trim().split("\n").map((line) => JSON.parse(line));
    const { timeMs, iterations, warmupTimeMs, warmupIterations } = alpha.runtime;

    assert.equal(alpha.suite, "fixtures / alpha");
    assert.deepEqual([timeMs, iterations, warmupTimeMs, warmupIterations], [1, 2, 3, 4]);
    assert.deepEqual(failing.results, [{ task: "failing", error: "boom" }]);
    assert.equal(status, 1);
    assert.equal(runCli("alpha", ...budget).status, 0);
  });

  it("should print its usage", () => {
    assert.match(runCli("--help").stdout, /^Usage: jolly-bench [^]+\n {2}--task <substring> /);
  });

  it("should explain why it has nothing to run", () => {
    for (const [args, message] of [
      [["absent"], "No benchmark file matched absent"],
      [["--pattern", "absent"], "No benchmark file found"],
      [["broken"], `${kBroken} must default-export a suite created with defineSuite()`],
      [["alpha", "--task", "absent"], "No benchmark task matched \"absent\""]
    ] as const) {
      const { status, stderr } = runCli(...args);

      assert.equal(stderr.trim(), message);
      assert.equal(status, 1, message);
    }
  });
});
