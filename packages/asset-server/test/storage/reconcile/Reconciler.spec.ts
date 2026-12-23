// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as EventStore from "@jolly-pixel/event-store";
import { MemoryAssetSource } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import {
  ASSET_CREATED,
  ASSET_DELETED,
  ASSET_INDEX_PATH,
  ASSET_RENAMED,
  ASSET_UPDATED
} from "#src/index.ts";
import type { ReconcileReport } from "#src/storage/reconcile/index.ts";
import {
  syncHarness,
  type SyncHarness
} from "../../helpers/backend.ts";
import {
  counterHandler,
  linkHandler
} from "../../helpers/kinds.ts";
import { bytes } from "../../helpers/bytes.ts";

// CONSTANTS
const kNothing: ReconcileReport = {
  created: 0,
  updated: 0,
  renamed: 0,
  deleted: 0,
  failed: 0
};

async function reconcile(
  harness: SyncHarness,
  paths?: string[]
): Promise<ReconcileReport> {
  return (await harness.reconciler.reconcile(paths)).unwrap();
}

async function eventTypes(
  harness: SyncHarness
): Promise<string[]> {
  return (await harness.lifecycle()).map((event) => event.eventType);
}

describe("Reconciler — cold start", () => {
  test("creates each discovered file once, without rewriting it", async(t) => {
    const source = new MemoryAssetSource([
      ["a.png", bytes("one")],
      ["nested/b.counter", bytes("2")]
    ]);
    const write = t.mock.method(source, "write");
    await using harness = await syncHarness({
      source,
      handlers: [counterHandler()]
    });

    const [first, second] = await Promise.all([
      reconcile(harness),
      reconcile(harness)
    ]);
    await harness.projector.flush();

    assert.deepEqual(first, { ...kNothing, created: 2 });
    assert.deepEqual(second, kNothing);
    assert.deepEqual(await eventTypes(harness), [ASSET_CREATED, ASSET_CREATED]);
    assert.strictEqual(harness.assetIndex.byPath("a.png")?.kind, "binary");
    assert.strictEqual(harness.assetIndex.byPath("nested/b.counter")?.kind, "counter");
    assert.strictEqual(harness.projector.pending, 0);
    assert.ok(write.mock.calls.every(
      ({ arguments: [path] }) => path.startsWith(".jollypixel/")
    ));
  });

  test("re-creates a binary asset with the kind that now claims its path", async() => {
    const source = new MemoryAssetSource([["a.counter", bytes("2")]]);
    await using eventStore = EventStore.persistence.memory();
    {
      await using first = await syncHarness({ source, eventStore });
      await reconcile(first);
    }

    await using harness = await syncHarness({
      source,
      eventStore,
      handlers: [counterHandler()]
    });

    assert.deepEqual(await reconcile(harness), {
      ...kNothing,
      created: 1,
      deleted: 1
    });
    assert.strictEqual(harness.assetIndex.byPath("a.counter")?.kind, "counter");
  });

  test("reuses the ids a valid asset index already carries", async() => {
    const source = new MemoryAssetSource([
      ["a.png", bytes("one")],
      [
        ASSET_INDEX_PATH,
        bytes('{"version":1,"assets":[{"id":"kept-id","path":"a.png","kind":"binary"}]}')
      ]
    ]);
    await using harness = await syncHarness({ source });

    await reconcile(harness);

    assert.strictEqual(harness.projector.assetAt("a.png"), "kept-id");
  });
});

describe("Reconciler — external drift", () => {
  test("git-pull-shaped drift resolves in a single pass", async() => {
    await using harness = await syncHarness({ handlers: [linkHandler()] });
    const { source, projector } = harness;
    const edited = await harness.create("a.png", "one");
    const gone = await harness.create("gone.png", "three");
    const moved = await harness.create("moved.png", "four");
    await harness.create("dependent.link", gone.assetId);
    await projector.flush();
    assert.deepEqual(await reconcile(harness), kNothing);

    await source.write("a.png", bytes("edited"));
    await source.delete("gone.png");
    await source.delete("moved.png");
    await source.write("elsewhere/moved.png", bytes("four"));
    await source.write("added.png", bytes("five"));
    const report = await reconcile(harness);
    await projector.flush();

    assert.deepEqual(report, {
      created: 1,
      updated: 1,
      renamed: 1,
      deleted: 1,
      failed: 0
    });
    const events = (await harness.lifecycle()).slice(4);
    assert.deepEqual(
      events.map(({ eventType, assetId }) => [eventType, assetId]),
      [
        [ASSET_DELETED, gone.assetId],
        [ASSET_RENAMED, moved.assetId],
        [ASSET_UPDATED, edited.assetId],
        [ASSET_CREATED, projector.assetAt("added.png")]
      ]
    );
    for (const { actor } of events) {
      assert.deepEqual(actor, { type: "system", source: "fs-watcher" });
    }
    assert.strictEqual(projector.assetAt("elsewhere/moved.png"), moved.assetId);
    assert.strictEqual(harness.assetIndex.byId(gone.assetId), undefined);
    assert.strictEqual(await harness.read("a.png"), "edited");
    assert.deepEqual(await reconcile(harness), kNothing);
  });
});

describe("Reconciler — scoped passes", () => {
  test("reads only the paths it is given", async(t) => {
    await using harness = await syncHarness();
    await harness.create("a.png", "hello");
    await harness.create("b.png", "hello");
    await harness.projector.flush();
    await harness.source.write("a.png", bytes("edited a"));
    await harness.source.write("b.png", bytes("edited b"));

    const read = t.mock.method(harness.source, "read");

    assert.deepEqual(await reconcile(harness, ["a.png"]), { ...kNothing, updated: 1 });
    assert.deepEqual(
      [...new Set(read.mock.calls.map((call) => call.arguments[0]))],
      ["a.png"]
    );
  });

  test("matches a rename given both of its paths or half of it", async() => {
    for (const scope of [["a.png", "b.png"], ["a.png"], ["b.png"]]) {
      await using harness = await syncHarness();
      const { assetId } = await harness.create("a.png", "hello");
      await harness.projector.flush();
      await harness.source.write("b.png", bytes("hello"));
      await harness.source.delete("a.png");

      const report = await reconcile(harness, scope);

      assert.deepEqual(report, { ...kNothing, renamed: 1 }, scope.join());
      assert.strictEqual(harness.projector.assetAt("b.png"), assetId, scope.join());
    }
  });

  test("a vanished path in scope is a delete", async() => {
    await using harness = await syncHarness();
    const { assetId } = await harness.create("a.png", "hello");
    await harness.projector.flush();
    await harness.source.delete("a.png");

    assert.deepEqual(await reconcile(harness, ["a.png"]), { ...kNothing, deleted: 1 });
    assert.strictEqual(harness.projector.desired(assetId), null);
  });

  test("leaves a file the projector is still writing alone", async() => {
    await using harness = await syncHarness();
    const gate = Promise.withResolvers<void>();
    const write = harness.source.write.bind(harness.source);
    harness.source.write = async(path, data) => {
      await write(path, data);
      if (path === "a.png") {
        await gate.promise;
      }
    };
    await harness.create("a.png", "hello");
    const flushed = harness.projector.flush();
    while (!harness.projector.isWriting("a.png")) {
      await Promise.resolve();
    }

    const report = await reconcile(harness, ["a.png"]);
    gate.resolve();
    await flushed;

    assert.deepEqual(report, kNothing);
    assert.deepEqual(await eventTypes(harness), [ASSET_CREATED]);
  });
});

describe("Reconciler — failures", () => {
  test("an unreadable file is counted, never created nor deleted", async(t) => {
    await using harness = await syncHarness();
    const { source } = harness;
    await source.write("kept.png", bytes("one"));
    await reconcile(harness);
    await source.write("broken.png", bytes("two"));
    await source.write("readable.png", bytes("three"));

    const read = source.read.bind(source);
    t.mock.method(source, "read", (path: string) => (path === "readable.png" ?
      read(path) :
      Promise.reject(new Error("EIO"))));

    assert.deepEqual(await reconcile(harness), {
      ...kNothing,
      created: 1,
      failed: 2
    });
    assert.deepEqual(await eventTypes(harness), [ASSET_CREATED, ASSET_CREATED]);
  });

  test("a failing append is counted instead of reported as success", async(t) => {
    await using harness = await syncHarness();
    await harness.source.write("a.png", bytes("one"));
    t.mock.method(harness.eventStore.writer, "append", () => {
      throw new Error("log unavailable");
    });

    assert.deepEqual(await reconcile(harness), { ...kNothing, failed: 1 });
  });

  test("an unlistable source fails the pass", async(t) => {
    await using harness = await syncHarness();
    t.mock.method(harness.source, "list", () => Promise.reject(new Error("offline")));

    const result = await harness.reconciler.reconcile();

    assert.match(String(result.val), /offline/);
  });
});
