// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import {
  ProjectionState,
  type AssetProjectionChange
} from "#src/storage/projection/index.ts";
import {
  ACTOR,
  countingReads,
  syncHarness
} from "../../helpers/backend.ts";
import { bytes, text } from "../../helpers/bytes.ts";
import { recordingLogger } from "../../helpers/logger.ts";

class SlowAssetSource extends MemoryAssetSource {
  override async write(
    path: string,
    data: Uint8Array
  ): Promise<void> {
    await setImmediate();
    await super.write(path, data);
  }
}

describe("AssetProjector — lifecycle", () => {
  test("each lifecycle event lands on the source", async() => {
    await using harness = await syncHarness();

    const { assetId, eventId } = await harness.create("a.png", "one");
    await harness.projector.flush();
    assert.deepEqual(await harness.files(), { "a.png": "one" });
    assert.strictEqual(harness.state.checkpoint(assetId), eventId);

    await harness.update(assetId, "two");
    await harness.projector.flush();
    assert.deepEqual(await harness.files(), { "a.png": "two" });

    await harness.rename(assetId, "renamed/b.png");
    await harness.projector.flush();
    assert.deepEqual(await harness.files(), { "renamed/b.png": "two" });

    await harness.remove(assetId);
    await harness.projector.flush();
    assert.deepEqual(await harness.files(), {});
  });

  test("assetAt follows creates, renames and deletes", async() => {
    await using harness = await syncHarness();
    const { projector } = harness;
    const { assetId, eventData } = await harness.create("a.png", "0");
    assert.strictEqual(projector.assetAt("a.png"), assetId);

    await harness.rename(assetId, "b.png");
    assert.strictEqual(projector.assetAt("a.png"), null);
    assert.strictEqual(projector.assetAt("b.png"), assetId);

    await harness.remove(assetId);
    assert.strictEqual(projector.assetAt("b.png"), null);

    await harness.append("first", "binary", "asset.created", eventData);
    await harness.append("second", "binary", "asset.created", eventData);
    await harness.rename("first", "c.png");
    assert.strictEqual(projector.assetAt("a.png"), "second", "a path two assets claimed");
  });

  test("a projected asset is read back from its file, not held", async() => {
    await using harness = await syncHarness();
    const { assetId } = await harness.create("a.png", "hello");
    await harness.projector.flush();

    await harness.source.write("a.png", bytes("on disk"));

    assert.deepEqual(await harness.projector.read(assetId), bytes("on disk"));
  });

  test("an already projected write records state without writing", async() => {
    await using harness = await syncHarness();

    const created = (await harness.writer.create({
      path: "a.png",
      data: bytes("hello"),
      actor: ACTOR,
      alreadyProjected: true
    })).unwrap();
    await harness.projector.flush();

    assert.deepEqual(await harness.files(), {});
    assert.strictEqual(harness.projector.pending, 0);
    assert.strictEqual(harness.state.checkpoint(created.assetId), created.eventId);
  });

  test("projects events that arrive while a write is in flight", async() => {
    await using harness = await syncHarness({ source: new SlowAssetSource() });
    const updated = await harness.create("a.png", "0");
    for (let index = 1; index <= 5; index++) {
      await harness.update(updated.assetId, String(index));
    }
    const removed = await harness.create("b.png", "0");
    await harness.remove(removed.assetId);
    await harness.projector.flush();

    assert.deepEqual(await harness.files(), { "a.png": "5" });
    assert.strictEqual(harness.projector.pending, 0);
  });

  test("emits the desired state after each folded lifecycle event", async() => {
    await using harness = await syncHarness();
    const changes: AssetProjectionChange[] = [];
    harness.projector.on("changed", (change) => changes.push(change));

    const { assetId } = await harness.create("a.png", "0");
    await harness.append(assetId, "binary", "asset.updated", { path: "b.png" });
    await harness.remove(assetId);

    assert.deepEqual(
      changes.map(({ eventType, desired }) => [eventType, desired?.path]),
      [
        ["asset.created", "a.png"],
        ["asset.deleted", undefined]
      ]
    );
  });
});

describe("AssetProjector — load", () => {
  test("reads each asset's newest checkpoint and the renames after it", async() => {
    await using harness = await syncHarness();
    const updated = await harness.create("a.png", "0");
    for (let index = 1; index <= 20; index++) {
      await harness.update(updated.assetId, String(index));
    }
    const renamed = await harness.create("b.png", "one");
    await harness.update(renamed.assetId, "two");
    await harness.rename(renamed.assetId, "c.png");
    const removed = await harness.create("d.png", "one");
    await harness.remove(removed.assetId);
    await harness.projector.flush();

    const counter = countingReads(harness.eventStore);
    const replayed = await harness.replay({ eventStore: counter.store });

    assert.strictEqual(counter.read, 4);
    assert.deepEqual(await replayed.read(updated.assetId), bytes("20"));
    assert.strictEqual(replayed.assetAt("c.png"), renamed.assetId);
    assert.deepEqual(await replayed.read(renamed.assetId), bytes("two"));
    assert.strictEqual(replayed.desired(removed.assetId), null);
  });

  test("replays the whole log on an empty source", async() => {
    await using harness = await syncHarness();
    const { assetId } = await harness.create("a.png", "one");
    await harness.update(assetId, "two");
    await harness.rename(assetId, "b.png");

    const source = new MemoryAssetSource();
    const replayed = await harness.replay({
      source,
      state: await ProjectionState.load(source)
    });
    await replayed.flush();

    assert.deepEqual(await source.list(), ["b.png"]);
    assert.strictEqual(text(await source.read("b.png")), "two");
  });
});

describe("AssetProjector — failed writes", () => {
  test("a failed write stays pending until a later flush, without blocking others", async(t) => {
    await using harness = await syncHarness();
    const write = harness.source.write.bind(harness.source);
    const failing = t.mock.method(
      harness.source,
      "write",
      (path: string, data: Uint8Array) => (path === "bad.png" ?
        Promise.reject(new Error("disk full")) :
        write(path, data))
    );
    const bad = await harness.create("bad.png", "x");
    const good = await harness.create("good.png", "y");
    await harness.projector.flush();

    assert.strictEqual(harness.state.checkpoint(bad.assetId), 0);
    assert.strictEqual(harness.state.failure(bad.assetId)?.reason, "disk full");
    assert.strictEqual(harness.projector.pending, 1);
    assert.deepEqual(await harness.projector.read(bad.assetId), bytes("x"));
    assert.strictEqual(harness.state.checkpoint(good.assetId), good.eventId);
    assert.deepEqual(await harness.files(), { "good.png": "y" });

    failing.mock.restore();
    await harness.projector.flush();

    assert.strictEqual(await harness.read("bad.png"), "x");
    assert.strictEqual(harness.state.checkpoint(bad.assetId), bad.eventId);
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

describe("AssetProjector — rejected events", () => {
  const kRejections = [
    {
      eventType: "asset.updated",
      eventData: { path: "a.png", kind: "binary", hash: "h2" },
      warnings: [["malformed", /size/]],
      replayedPath: undefined
    },
    {
      eventType: "asset.updated",
      eventData: {
        path: "a.png",
        kind: "binary",
        hash: "h2",
        size: 3,
        content: { type: "ref", hash: "h2", size: 3 }
      },
      warnings: [["unsupported", /./]],
      replayedPath: undefined
    },
    {
      eventType: "asset.renamed",
      eventData: "not-an-object",
      warnings: [["malformed", /./]],
      replayedPath: "a.png"
    },
    {
      eventType: "asset.deleted",
      eventData: { path: "a.png" },
      warnings: [["malformed", /kind/]],
      replayedPath: undefined
    },
    {
      eventType: "asset.archived",
      eventData: {},
      warnings: [],
      replayedPath: "a.png"
    }
  ] as const;

  for (const { eventType, eventData, warnings, replayedPath } of kRejections) {
    test(`skips ${eventType} ${JSON.stringify(eventData)}`, async() => {
      await using harness = await syncHarness();
      const { assetId } = await harness.create("a.png", "one");
      await harness.projector.flush();
      await harness.append(assetId, "binary", eventType, eventData);
      await harness.projector.flush();

      assert.deepEqual(await harness.files(), { "a.png": "one" });
      assert.strictEqual(harness.projector.pending, 0);

      const { logger, records } = recordingLogger();
      const replayed = await harness.replay({ logger });
      const warned = records.filter((record) => record.level === "warn");

      assert.strictEqual(replayed.desired(assetId)?.path, replayedPath);
      assert.strictEqual(warned.length, warnings.length);
      for (const [index, [reason, detail]] of warnings.entries()) {
        assert.strictEqual(warned[index].metadata.reason, reason);
        assert.match(String(warned[index].metadata.detail), detail);
      }
    });
  }
});
