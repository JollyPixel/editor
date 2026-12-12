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
      ["fps", "ms", "worstMs", "heap"]
    );
    for (const definition of recorder.definitions) {
      assert.equal(typeof definition.palette?.ink, "string");
      assert.equal(typeof definition.palette?.bed, "string");
    }
  });

  it("files the built-in metrics under Frame, charting the frame times", () => {
    const recorder = new StatsRecorder({
      performance: {
        now: () => 0,
        memory: {
          usedJSHeapSize: 0
        }
      }
    });

    assert.deepEqual(
      recorder.definitions.map(({ id, group, view }) => [id, group, view]),
      [
        ["fps", "Frame", "figure"],
        ["ms", "Frame", "chart"],
        ["worstMs", "Frame", "chart"],
        ["heap", "Frame", "figure"]
      ]
    );
  });
});
