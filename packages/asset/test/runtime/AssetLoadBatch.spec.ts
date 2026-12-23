// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import {
  AssetBatchLoadError,
  type AssetLoadBatch
} from "../../src/index.ts";
import {
  createCoordinator,
  FAREWELL,
  GREETING
} from "../helpers/coordinator.ts";

function readState(
  { status, completed, total }: AssetLoadBatch
) {
  return [status, completed, total];
}

describe("AssetLoadBatch", () => {
  test("loads each distinct asset of its snapshot that is not ready", async(t) => {
    const load = t.mock.fn(async() => "loaded");
    const coordinator = createCoordinator(load);
    const references = [GREETING, GREETING];

    const first = coordinator.loadBatch(references);
    references.push(FAREWELL);
    assert.deepEqual(readState(first), ["loading", 0, 1]);
    await first.done;
    assert.deepEqual(readState(first), ["ready", 1, 1]);
    assert.equal(coordinator.get(GREETING), "loaded");

    const second = coordinator.loadBatch(references);
    assert.deepEqual(readState(second), ["loading", 1, 2]);
    await second.done;
    assert.deepEqual(readState(second), ["ready", 2, 2]);
    assert.equal(load.mock.callCount(), 2);

    assert.deepEqual(readState(coordinator.loadBatch(references)), ["ready", 2, 2]);
    assert.deepEqual(readState(coordinator.loadBatch([])), ["ready", 0, 0]);
  });

  test("overlapping batches share loads but not progress or failures", async(t) => {
    const error = new Error("offline");
    const load = t.mock.fn(async() => "loaded");
    load.mock.mockImplementationOnce(() => Promise.reject(error), 1);
    const coordinator = createCoordinator(load);
    const progress: unknown[][] = [[], []];

    const [ready, failed] = [[GREETING], [GREETING, FAREWELL]].map(
      (references, index) => coordinator.loadBatch(references, {
        onProgress: ({ record, ...rest }) => progress[index].push({
          id: record.id.value,
          ...rest
        })
      })
    );
    await ready.done;
    await assert.rejects(failed.done, AssetBatchLoadError);

    assert.equal(load.mock.callCount(), 2);
    assert.deepEqual(readState(ready), ["ready", 1, 1]);
    assert.deepEqual(ready.failures, []);
    assert.deepEqual(readState(failed), ["failed", 2, 2]);
    assert.deepEqual(progress, [
      [{ id: "greeting", status: "ready", completed: 1, total: 1 }],
      [
        { id: "greeting", status: "ready", completed: 1, total: 2 },
        { id: "farewell", status: "failed", error, completed: 2, total: 2 }
      ]
    ]);

    const retried = coordinator.loadBatch([FAREWELL]);
    await retried.done;
    assert.deepEqual(readState(retried), ["ready", 1, 1]);
  });

  test("records a rejection without an error value", async() => {
    const coordinator = createCoordinator(async() => {
      const reason: unknown = undefined;

      throw reason;
    });
    const batch = coordinator.loadBatch([GREETING]);

    await assert.rejects(batch.done, (error: unknown) => {
      assert.ok(error instanceof AssetBatchLoadError);
      assert.deepEqual(error.failures, batch.failures);

      return true;
    });
    assert.equal(batch.status, "failed");
    assert.equal(batch.failures.length, 1);
    assert.equal(batch.failures[0].record.id.value, "greeting");
    assert.equal(batch.failures[0].error, undefined);
  });

  test("rethrows progress callback errors outside the batch", async(t) => {
    const queued: Array<() => void> = [];
    t.mock.method(globalThis, "queueMicrotask", (callback: () => void) => {
      queued.push(callback);
    });
    const progressError = new Error("progress failed");
    const batch = createCoordinator().loadBatch([GREETING], {
      onProgress() {
        throw progressError;
      }
    });

    await batch.done;

    assert.equal(batch.status, "ready");
    assert.equal(queued.length, 1);
    assert.throws(queued[0], progressError);
  });
});
