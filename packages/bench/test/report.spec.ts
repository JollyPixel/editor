// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  createReport,
  createReporter
} from "../src/index.ts";

describe("reports", () => {
  it("should merge a foreign runtime over the host metadata", () => {
    const { runtime } = createReport({
      suite: "unit / browser",
      runtime: {
        userAgent: "HeadlessChrome",
        cpu: "foreign"
      },
      results: []
    });

    assert.equal(runtime.userAgent, "HeadlessChrome");
    assert.equal(runtime.cpu, "foreign");
    assert.equal(runtime.node, process.version);
  });

  it("should print one JSON line per report in json format", (context) => {
    const { mock: log } = context.mock.method(console, "log", () => void 0);
    const report = createReport({
      suite: "unit / json",
      results: [{ task: "task" }]
    });

    createReporter("json").print(report);

    assert.equal(log.callCount(), 1);
    assert.deepEqual(JSON.parse(String(log.calls[0].arguments[0])), report);
  });

  it("should print the runtime once, a single row vertically and several as a table", (context) => {
    const { mock: log } = context.mock.method(console, "log", () => void 0);
    const { mock: table } = context.mock.method(console, "table", () => void 0);
    const rows = [{ task: "first" }, { task: "second" }];
    const single = createReport({
      suite: "unit / single",
      results: rows.slice(1)
    });
    const reporter = createReporter("table");

    reporter.print(single);
    reporter.print({
      ...single,
      suite: "unit / several",
      results: rows
    });

    assert.deepEqual(
      log.calls.map((call) => call.arguments[0]),
      ["# Runtime", "\n# unit / single", "\n# unit / several"]
    );
    assert.deepEqual(
      table.calls.map((call) => call.arguments[0]),
      [single.runtime, rows[1], rows]
    );
  });
});
