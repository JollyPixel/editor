// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  WorkspaceTimings,
  type TestRecord
} from "../../timings/WorkspaceTimings.ts";

function record(
  options: Partial<TestRecord>
): TestRecord {
  return {
    kind: "test",
    file: "a.spec.ts",
    name: "a",
    durationMs: 5,
    completedAt: 1_100,
    passed: true,
    ...options
  };
}

function timings(
  ...records: TestRecord[]
): WorkspaceTimings {
  return new WorkspaceTimings({
    workspace: "packages/ui",
    startedAt: 1_000,
    endedAt: 2_000,
    exitCode: 0,
    records
  });
}

describe("WorkspaceTimings", () => {
  it("splits the run into its startup, its tests and what lingers after them", () => {
    const { wallMs, startupMs, lingerMs, tests } = timings(
      record({ completedAt: 1_500, durationMs: 20 }),
      record({ completedAt: 1_300, durationMs: 50 }),
      record({ kind: "file", completedAt: 1_900, durationMs: 800 })
    );

    assert.deepEqual([wallMs, startupMs, lingerMs, tests.length], [1_000, 250, 500, 2]);
  });

  it("counts a run without tests as startup", () => {
    assert.equal(timings().startupMs, 1_000);
  });

  it("lists the tests over the threshold, slowest first", () => {
    const slow = timings(
      record({ name: "at", durationMs: 10 }),
      record({ name: "over", durationMs: 11 }),
      record({ name: "slowest", durationMs: 30 })
    ).slowerThan(10);

    assert.deepEqual(slow.map(({ name }) => name), ["slowest", "over"]);
  });

  it("finds the files that outlive their last test", () => {
    const files = timings(
      record({ completedAt: 1_100 }),
      record({ completedAt: 1_200 }),
      record({ kind: "file", completedAt: 1_900 }),
      record({ file: "b.spec.ts", completedAt: 1_100 }),
      record({ kind: "file", file: "b.spec.ts", completedAt: 1_110 }),
      record({ kind: "file", file: "empty.spec.ts", completedAt: 1_900 })
    ).lingeringFiles(500);

    assert.deepEqual(files, [{ file: "a.spec.ts", lingerMs: 700 }]);
  });
});
