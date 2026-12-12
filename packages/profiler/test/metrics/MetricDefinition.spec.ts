// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  resolveMetricFormat,
  resolveMetricRange,
  type MetricDefinition
} from "#src/metrics/MetricDefinition.ts";

describe("resolveMetricRange", () => {
  it("resolves fixed and automatic graph bounds", () => {
    assert.deepEqual(
      resolveMetricRange(
        { id: "auto", label: "Auto" },
        [4, 2, 8]
      ),
      { min: 2, max: 8 }
    );
    assert.deepEqual(
      resolveMetricRange(
        { id: "fixed", label: "Fixed", min: 0, max: 10 },
        [4, 2, 8]
      ),
      { min: 0, max: 10 }
    );
  });

  it("scans the history only for a missing bound", () => {
    assert.deepEqual(
      resolveMetricRange(
        { id: "floor", label: "Floor", min: 0 },
        [4, 2, 8]
      ),
      { min: 0, max: 8 }
    );
    assert.deepEqual(
      resolveMetricRange(
        { id: "ceiling", label: "Ceiling", max: 10 },
        [4, 2, 8]
      ),
      { min: 2, max: 10 }
    );
  });

  it("falls back to zero for an empty history", () => {
    assert.deepEqual(
      resolveMetricRange(
        { id: "auto", label: "Auto" },
        []
      ),
      { min: 0, max: 0 }
    );
  });

  it("handles a history longer than the spread argument limit", () => {
    const history = Array.from({ length: 200_000 }, (_, index) => index % 97);

    assert.deepEqual(
      resolveMetricRange(
        { id: "auto", label: "Auto" },
        history
      ),
      { min: 0, max: 96 }
    );
  });
});

describe("resolveMetricFormat", () => {
  it("prefers the format a definition carries", () => {
    const format = resolveMetricFormat({
      id: "chunks",
      label: "chunks",
      unit: "ms",
      format: () => "kept"
    });

    assert.equal(format(1), "kept");
  });

  it("maps a unit to its formatter", () => {
    function formatSample(
      unit: MetricDefinition["unit"]
    ): string {
      return resolveMetricFormat({ id: "a", label: "a", unit })(1234.5);
    }

    assert.equal(formatSample("count"), "1,235");
    assert.equal(formatSample("integer"), "1235");
    assert.equal(formatSample("decimal"), "1234.5");
    assert.equal(formatSample("ms"), "1234.5 ms");
    assert.equal(formatSample("percent"), "1234.5 %");
    assert.equal(formatSample("bytes"), "1.2 KiB");
  });

  it("falls back to whole numbers when a definition names neither", () => {
    const format = resolveMetricFormat({ id: "a", label: "a" });

    assert.equal(format(1234.5), "1235");
  });
});
