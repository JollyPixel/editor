// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  BenchmarkError,
  Flag,
  LoadHarness
} from "../../src/index.ts";
import type { FixtureWorkload } from "../fixtures/load/driver.ts";

// CONSTANTS
const kRun = "--clients 2 --workers 3 --rate 20 --duration 0.4 --warmup 0.4 --json".split(" ");

function fixtureHarness(
  server = "load/server.ts"
): LoadHarness<{ "round-trip": number; }, null, FixtureWorkload> {
  return new LoadHarness({
    name: "fixture / load",
    summary: "Drives the fixture server.",
    flags: {
      "round-trip": Flag.nonNegative(0, "round trip duration", "ms")
    },
    server: new URL(`../fixtures/${server}`, import.meta.url),
    driver: new URL("../fixtures/load/driver.ts", import.meta.url),
    plan: (values) => {
      if (values.clients > 10) {
        throw new BenchmarkError("--clients is capped at 10");
      }

      return {
        serverConfig: null,
        workload: { roundTripMs: values["round-trip"] },
        columns: { clients: values.clients }
      };
    }
  });
}

describe("LoadHarness", () => {
  it("should print the usage for --help, harness flags before the shared ones", async(context) => {
    const { mock: log } = context.mock.method(console, "log", () => void 0);

    assert.equal(await fixtureHarness().run(["--help"]), null);

    const [usage, options] = String(log.calls[0].arguments[0]).split("\n\nOptions:\n");
    assert.equal(usage, "Usage: pnpm bench:load [options]\n\nDrives the fixture server.");
    assert.match(
      options,
      /^ {2}--round-trip <ms> .+\n {2}--clients <n> +connected clients \(default 50\)\n/
    );
  });

  it("should report a rejected flag or plan and fail the exit code", async(context) => {
    const { mock: error } = context.mock.method(console, "error", () => void 0);
    context.after(() => {
      process.exitCode = undefined;
    });

    for (const [clients, message] of [
      ["0", "--clients expects a positive number, got \"0\""],
      ["11", "--clients is capped at 10"]
    ]) {
      process.exitCode = undefined;

      assert.equal(await fixtureHarness().run(["--clients", clients]), null);
      assert.equal(process.exitCode, 1);
      assert.equal(error.calls.at(-1)?.arguments[0], message);
    }
  });

  it("should reject when the server exits before listening", async() => {
    await assert.rejects(
      fixtureHarness("bench/broken.bench.ts").run(kRun),
      /exited before sending "listening"/
    );
  });

  it("should drive the entries at the rate and report one row with the load settings", async(context) => {
    const { mock: log } = context.mock.method(console, "log", () => void 0);
    const value = await fixtureHarness().run(kRun);

    assert.ok(value !== null);
    assert.equal(value.suite, "fixture / load");
    assert.equal(value.runtime.workers, 2);
    assert.equal(value.runtime.durationMs, 400);
    assert.equal(value.runtime.warmupMs, 400);

    const [row] = value.results;
    const sent = Number(row["sent/s"]);
    assert.equal(row.clients, 2);
    assert.ok(sent > 0 && sent <= 2 * 20 * 1.5);
    assert.ok(Math.abs(Number(row["received/s"]) - sent * 2) <= 2);
    assert.ok(Math.abs(Number(row["MB/s in"]) - sent) <= 1);
    assert.equal(Math.round(Number(row["peer p50 (ms)"])), 3);
    assert.equal(row["own p50 (ms)"], null);
    assert.deepEqual(JSON.parse(String(log.calls[0].arguments[0])), value);
  });

  it("should hold each entry until its round trip settles and time it", async(context) => {
    context.mock.method(console, "log", () => void 0);
    const value = await fixtureHarness().run([...kRun, "--rate", "200", "--round-trip", "25"]);

    assert.ok(value !== null);
    const [row] = value.results;
    assert.ok(Number(row["own p50 (ms)"]) >= 20);
    assert.ok(Number(row["sent/s"]) <= 2 * (1_000 / 25) * 1.2);
  });
});
