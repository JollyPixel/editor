// Import Node.js Dependencies
import {
  afterEach,
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { ProjectionState } from "#src/storage/projection/index.ts";
import { PROJECTION_STATE_PATH } from "#src/storage/stateDirectory.ts";
import { syncHarness } from "../../helpers/backend.ts";
import { bytes } from "../../helpers/bytes.ts";
import { failWrites } from "../../helpers/failWrites.ts";

describe("AssetProjector — failed writes", () => {
  afterEach(() => mock.restoreAll());

  test("a failed write stays pending until a later flush, without blocking others", async() => {
    await using harness = await syncHarness();
    const failing = failWrites(harness.source, "bad.png");
    const bad = await harness.create("bad.png", "x");
    const good = await harness.create("good.png", "y");
    await harness.projector.flush();

    assert.strictEqual(harness.state.checkpoint(bad.assetId), 0);
    assert.strictEqual(harness.state.failure(bad.assetId)?.reason, "disk full");
    assert.strictEqual(harness.projector.pending, 1);
    assert.deepEqual(await harness.projector.read(bad.assetId), bytes("x"));
    assert.strictEqual(harness.state.checkpoint(good.assetId), good.eventId);
    assert.deepEqual(await harness.files(), { "good.png": "y" });

    failing.restore();
    await harness.projector.flush();

    assert.strictEqual(await harness.read("bad.png"), "x");
    assert.strictEqual(harness.state.checkpoint(bad.assetId), bad.eventId);
  });

  test("a failed write is retried until it lands", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using harness = await syncHarness();
    const { projector, source, state } = harness;
    const failing = failWrites(source, "a.png");
    const { assetId, eventId } = await harness.create("a.png", "x");
    await projector.flush("idle");

    for (const [delay, attempts] of [[1_000, 2], [2_000, 3]]) {
      t.mock.timers.tick(delay);
      await projector.flush("idle");
      assert.strictEqual(state.failure(assetId)?.attempts, attempts);
    }
    failing.restore();
    t.mock.timers.tick(4_000);
    await projector.flush("idle");

    assert.deepEqual(await harness.files(), { "a.png": "x" });
    assert.strictEqual(state.checkpoint(assetId), eventId);
  });

  test("a closed projector retries nothing", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using harness = await syncHarness();
    const { projector, source, state } = harness;
    failWrites(source, "a.png");
    const { assetId } = await harness.create("a.png", "x");

    await projector.close();
    const attempts = state.failure(assetId)?.attempts;
    t.mock.timers.tick(60_000);
    await projector.flush("idle");

    assert.strictEqual(state.failure(assetId)?.attempts, attempts);
  });

  test("a retry due while the projector closes does not run after it", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using harness = await syncHarness();
    const { projector, source } = harness;
    const failing = failWrites(source, "a.png");
    await harness.create("a.png", "x");
    await projector.flush("idle");
    failing.restore();
    const outage = Promise.withResolvers<void>();
    const started = Promise.withResolvers<void>();
    const write = t.mock.method(source, "write", (_path: string) => {
      started.resolve();

      return outage.promise;
    });

    const closing = projector.close();
    await started.promise;
    t.mock.timers.tick(60_000);
    outage.reject(new Error("offline"));
    await closing;
    t.mock.timers.tick(60_000);
    await projector.flush("idle");

    assert.strictEqual(
      write.mock.calls.filter(({ arguments: [path] }) => path === "a.png").length,
      1
    );
  });

  test("checkpoints that failed to save are saved by a retry", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using harness = await syncHarness();
    const { projector, source } = harness;
    const failing = failWrites(source, PROJECTION_STATE_PATH);
    const { assetId, eventId } = await harness.create("a.png", "x");
    await projector.flush();
    assert.strictEqual(await source.exists(PROJECTION_STATE_PATH), false);

    failing.restore();
    t.mock.timers.tick(1_000);
    await projector.flush("idle");

    const persisted = await ProjectionState.load(source);
    assert.strictEqual(persisted.checkpoint(assetId), eventId);
  });

  test("an interrupted run converges on restart", async(t) => {
    await using eventStore = EventStore.persistence.memory();
    const source = new MemoryAssetSource();
    {
      await using harness = await syncHarness({ source, eventStore });
      const { assetId } = await harness.create("a.png", "one");
      await harness.projector.flush();
      t.mock.method(source, "write", () => Promise.reject(new Error("killed")));
      await harness.update(assetId, "two");
    }
    t.mock.restoreAll();

    await using restarted = await syncHarness({ source, eventStore });
    await restarted.projector.flush();

    assert.deepEqual(await restarted.files(), { "a.png": "two" });
  });

  test("persists checkpoints a second after a single-asset flush", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using harness = await syncHarness();

    const { assetId, eventId } = await harness.create("a.png", "hello");
    await harness.projector.flush(assetId);
    t.mock.timers.tick(1_000);
    await harness.projector.flush(assetId);

    const persisted = await ProjectionState.load(harness.source);
    assert.strictEqual(persisted.checkpoint(assetId), eventId);
  });
});
