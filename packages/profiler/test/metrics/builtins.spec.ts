// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { StatsRecorder } from "#src/metrics/StatsRecorder.ts";

describe("built-in metrics", () => {
  it("give every built-in metric a palette", () => {
    const recorder = new StatsRecorder({
      performance: {
        now: () => 0,
        memory: {
          usedJSHeapSize: 0
        }
      }
    });

    assert.deepEqual(
      recorder.definitions.map((definition) => definition.id),
      ["fps", "ms", "worstMs", "mb"]
    );
    for (const definition of recorder.definitions) {
      assert.equal(typeof definition.palette?.ink, "string");
      assert.equal(typeof definition.palette?.bed, "string");
    }
  });
});
