// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  BenchmarkConfig,
  batched,
  defineSuite,
  runSuites,
  type BenchmarkConfigValues,
  type BenchmarkReport,
  type SuiteOptions,
  type SuiteSetup
} from "../src/index.ts";

function fastConfig(
  overrides: Partial<BenchmarkConfigValues> = {}
): BenchmarkConfig {
  return new BenchmarkConfig({
    time: 1,
    iterations: 1,
    warmupTime: 1,
    warmupIterations: 1,
    batch: 100,
    format: "json",
    task: null,
    allocations: false,
    ...overrides
  });
}

async function run(
  setup: SuiteSetup,
  overrides?: Partial<BenchmarkConfigValues>,
  options?: SuiteOptions
): Promise<BenchmarkReport> {
  const report = await defineSuite("unit", setup, options).run(fastConfig(overrides));
  assert.ok(report !== null);

  return report;
}

describe("defineSuite", () => {
  it("should report the host, the sampling budget and one row per task", async() => {
    const { suite, runtime, results } = await run((bench) => {
      bench
        .add("first", () => void 0)
        .add("aborted", () => void 0, { signal: AbortSignal.abort() });
    }, { time: 2, iterations: 3 });

    assert.equal(suite, "unit");
    assert.equal(runtime.node, process.version);
    assert.equal(runtime.timeMs, 2);
    assert.equal(runtime.iterations, 3);

    const [first, aborted] = results;
    assert.equal(first.task, "first");
    assert.equal(typeof first["ops/sec"], "number");
    assert.equal(first["ns/op"], undefined);
    assert.equal(first["B/op"], undefined);
    assert.deepEqual(aborted, { task: "aborted", state: "aborted" });
  });

  it("should repeat only batched tasks and divide them by the batch size", async() => {
    let calls = 0;
    const { results: [plain, batch] } = await run((bench) => {
      bench
        .add("plain", () => void 0)
        .add("batched", batched(() => {
          calls++;
        }));
    }, { batch: 7 }, { opsPerIteration: 2 });

    assert.ok(calls > 0);
    assert.equal(calls % 7, 0);
    for (const [row, opsPerIteration] of [[plain, 2], [batch, 14]] as const) {
      const expected = Number(row["mean (ms)"]) * 1e6 / opsPerIteration;
      assert.ok(Math.abs(Number(row["ns/op"]) - expected) < 0.5, row.task);
    }
  });

  it("should measure the heap bytes per operation, except for failed or hooked tasks", async() => {
    const sink: unknown[][] = [];
    const hooks: string[] = [];
    function allocate(): void {
      sink[0] = Array.from({ length: 1_000 }, () => 0);
    }

    const { results } = await run((bench) => {
      bench
        .add("allocating", batched(allocate), {
          beforeAll: () => void hooks.push("before"),
          afterAll: () => void hooks.push("after")
        })
        .add("async", async() => allocate())
        .add("idle", batched(() => void 0))
        .add("beforeEach", allocate, { beforeEach: () => void 0 })
        .add("afterEach", allocate, { afterEach: () => void 0 })
        .add("failing", () => {
          throw new Error("boom");
        });
    }, { allocations: true, batch: 10 });
    const [allocating, pending, idle, ...skipped] = results.map((row) => row["B/op"]);

    assert.ok(allocating !== undefined && allocating >= 8_000 && allocating < 40_000);
    assert.ok(pending !== undefined && pending >= 8_000);
    assert.ok(idle !== undefined && idle < 64);
    assert.deepEqual(skipped, [undefined, undefined, undefined]);
    assert.equal(hooks.join(" "), "before after before after before after");
  });

  it("should set up and tear down around every run, even when a task throws", async() => {
    const order: string[] = [];
    const suite = defineSuite("unit", (bench) => {
      order.push("setup");
      bench.add("task", () => {
        order.push("task");
        throw new Error("boom");
      });

      return () => void order.push("teardown");
    });

    await suite.run(fastConfig());
    const report = await suite.run(fastConfig());

    assert.match(order.join(" "), /^(setup (task )+teardown ?){2}$/);
    assert.deepEqual(report?.results, [{ task: "task", error: "boom" }]);
  });
});

describe("batched", () => {
  it("should refuse to run outside a defineSuite() bench", () => {
    assert.throws(batched(() => void 0), /^BenchmarkError: batched\(\) tasks run only/);
  });
});

describe("runSuites", () => {
  const suites = ["first", "second"].map((name) => defineSuite(name, (bench) => {
    bench
      .add(`${name} task`, () => void 0)
      .add(`${name} other`, () => void 0);
  }));

  it("should run and print in order the suites and tasks the filter keeps", async() => {
    for (const [task, expected] of [
      [null, ["first task", "first other", "second task", "second other"]],
      ["task", ["first task", "second task"]],
      ["second o", ["second other"]]
    ] as const) {
      const printed: object[] = [];
      const reports = await runSuites(suites, {
        config: fastConfig({ task }),
        reporter: { print: (report) => void printed.push(report) }
      });

      assert.deepEqual(reports.flatMap((report) => report.results.map((row) => row.task)), expected);
      assert.deepEqual(printed, reports);
    }
  });

  it("should throw when nothing ran", async() => {
    await assert.rejects(
      runSuites(suites, { config: fastConfig({ task: "absent" }) }),
      /^BenchmarkError: No benchmark task matched "absent"$/
    );
    await assert.rejects(
      runSuites([], { config: fastConfig() }),
      /^BenchmarkError: No benchmark suite to run$/
    );
  });
});
