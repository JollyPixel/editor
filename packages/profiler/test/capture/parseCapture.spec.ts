// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { Capture } from "#src/capture/Capture.ts";
import { parseCapture } from "#src/capture/parseCapture.ts";

describe("parseCapture", () => {
  it("reads back what toJSON wrote", () => {
    const capture = new Capture({
      startedAt: Date.UTC(2026, 11, 12),
      metrics: [{ id: "fps", label: "FPS", unit: "integer", group: "Frame", better: "higher" }],
      samples: [{ time: 0, values: { fps: 60 } }],
      frames: [{ start: 0, duration: 16 }],
      spans: [
        { name: "task", track: "Long frames", start: 1, duration: 60 },
        {
          name: "script",
          track: "Long frames",
          start: 2,
          duration: 30,
          args: { source: "a.js", line: 4 }
        }
      ]
    });

    const parsed = parseCapture(JSON.parse(JSON.stringify(capture)));

    assert.equal(parsed.startedAt, capture.startedAt);
    assert.deepEqual(parsed.toJSON(), capture.toJSON());
  });

  it("refuses unknown versions and malformed fields", () => {
    const valid = {
      version: 1,
      startedAt: "2026-12-12T10:00:00.000Z",
      metrics: [],
      samples: [],
      frames: [],
      spans: []
    };

    assert.throws(() => parseCapture(null), /Invalid capture/);
    assert.throws(() => parseCapture({ ...valid, version: 2 }), /at version/);
    assert.throws(() => parseCapture({ ...valid, startedAt: "soon" }), /at startedAt/);
    assert.throws(() => parseCapture({ ...valid, spans: undefined }), /at spans/);
    assert.throws(
      () => parseCapture({ ...valid, frames: [{ start: 0 }] }),
      /at frames\[0\]\.duration/
    );
    assert.throws(
      () => parseCapture({ ...valid, metrics: [{ id: "a", label: "A", unit: "furlong" }] }),
      /at metrics\[0\]\.unit/
    );
    assert.throws(
      () => parseCapture({ ...valid, samples: [{ time: 0, values: { a: "1" } }] }),
      /at samples\[0\]\.values\.a/
    );
    assert.throws(
      () => parseCapture({
        ...valid,
        spans: [{ name: "a", track: "Main", start: 0, duration: 1, args: { a: [] } }]
      }),
      /at spans\[0\]\.args\.a/
    );
  });
});
