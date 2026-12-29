// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryAssetSource, writeJsonFile } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { PROJECTION_STATE_PATH } from "#src/index.ts";
import { ProjectionState } from "#src/storage/projection/index.ts";
import { recordingLogger } from "../../helpers/logger.ts";

describe("ProjectionState", () => {
  test("load keeps the entries that parse and warns once about the rest", async() => {
    const failure = { eventId: 4, attempts: 1, reason: "boom" };
    const documents = [
      {
        document: {
          version: 1,
          checkpoints: { a: 4, b: "4", c: 1.5 },
          failures: { a: failure, b: { eventId: 4, attempts: 1 } }
        },
        expected: { version: 1, checkpoints: { a: 4 }, failures: { a: failure } },
        dropped: [3]
      },
      {
        document: { version: 1, checkpoints: { a: 4 }, failures: {} },
        expected: { version: 1, checkpoints: { a: 4 }, failures: {} },
        dropped: []
      },
      ...[{ version: 1 }, null, "state", 42, []].map((document) => {
        return {
          document,
          expected: { version: 1, checkpoints: {}, failures: {} },
          dropped: []
        };
      })
    ];

    for (const { document, expected, dropped } of documents) {
      const source = new MemoryAssetSource();
      await writeJsonFile(source, PROJECTION_STATE_PATH, document);
      const { logger, records } = recordingLogger();

      const state = await ProjectionState.load(source, logger);

      const label = JSON.stringify(document);
      assert.deepEqual(JSON.parse(JSON.stringify(state)), expected, label);
      assert.deepEqual(records.map(({ metadata }) => metadata.dropped), dropped, label);
      assert.ok(records.every(({ level }) => level === "warn"), label);
    }
  });

  test("rewind forgets the checkpoints past the last event of their asset", () => {
    const state = new ProjectionState(new MemoryAssetSource());
    state.advance("behind", 1);
    state.advance("current", 3);
    state.advance("ahead", 9);
    state.advance("unknown", 4);

    const rewound = state.rewind(new Map([["behind", 2], ["current", 3], ["ahead", 5]]));

    assert.strictEqual(rewound, 2);
    assert.deepEqual({ ...state.toJSON().checkpoints }, {
      behind: 1,
      current: 3
    });
  });

  test("counts the attempts at one event until it advances", () => {
    const state = new ProjectionState(new MemoryAssetSource());

    state.recordFailure("a", 1, "boom");
    state.recordFailure("a", 1, "boom");
    assert.strictEqual(state.failure("a")?.attempts, 2);

    state.recordFailure("a", 2, "bang");
    assert.deepEqual(state.failure("a"), {
      eventId: 2,
      attempts: 1,
      reason: "bang"
    });

    state.advance("a", 2);
    assert.strictEqual(state.failure("a"), undefined);
    assert.strictEqual(state.checkpoint("a"), 2);
    assert.strictEqual(state.checkpoint("missing"), 0);

    state.advance("A", 3);
    assert.deepEqual(Object.keys(state.toJSON().checkpoints), ["A", "a"], "sorted");
  });
});
