// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { AssetPathEscapeError } from "@jolly-pixel/asset-source";
import { FilesystemAssetSource } from "@jolly-pixel/asset-source/node";

// Import Internal Dependencies
import {
  ASSET_CREATED,
  ASSET_DELETED,
  ASSET_RENAMED,
  ASSET_UPDATED,
  AssetPathConflictError,
  UnknownAssetError
} from "#src/index.ts";
import { AssetIndex } from "#src/storage/AssetIndex.ts";
import {
  ACTOR,
  syncHarness
} from "../../helpers/backend.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";
import { bytes } from "../../helpers/bytes.ts";

describe("AssetWriter — rename and remove", () => {
  test("append their event and keep the index in step", async() => {
    await using harness = await syncHarness();
    const { assetId } = await harness.create("a.png", "one");

    const renamed = await harness.rename(assetId, "b.png");
    await harness.projector.flush();

    assert.strictEqual(renamed.eventType, ASSET_RENAMED);
    assert.strictEqual(harness.assetIndex.byId(assetId)?.path, "b.png");
    assert.deepEqual(await harness.source.list(), ["b.png"]);

    const removed = await harness.remove(assetId);

    assert.strictEqual(removed.eventType, ASSET_DELETED);
    assert.strictEqual(harness.assetIndex.byId(assetId), undefined);
  });

  test("an index that failed to save is saved by a retry, until the writer closes", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await using harness = await syncHarness();
    const { source, writer } = harness;
    const { assetId } = await harness.create("a.png", "one");
    await harness.projector.flush();
    const failing = t.mock.method(
      source,
      "write",
      () => Promise.reject(new Error("offline"))
    );
    await writer.flush();

    failing.mock.restore();
    t.mock.timers.tick(1_000);
    await writer.rename({ assetId: "ghost", to: "b.png", actor: ACTOR });
    assert.strictEqual((await AssetIndex.load(source)).byId(assetId)?.path, "a.png");

    await harness.rename(assetId, "b.png");
    await harness.projector.flush();
    const offline = t.mock.method(
      source,
      "write",
      () => Promise.reject(new Error("offline"))
    );
    await writer.close();
    offline.mock.restore();
    t.mock.timers.tick(60_000);
    await writer.rename({ assetId: "ghost", to: "c.png", actor: ACTOR });
    assert.strictEqual((await AssetIndex.load(source)).byId(assetId)?.path, "a.png");
  });

  test("a refused rename appends nothing and keeps every file", async() => {
    await using directory = await tempDirectory();
    await using harness = await syncHarness({
      source: new FilesystemAssetSource(directory.root)
    });
    const { assetId } = await harness.create("a.png", "one");
    const taken = await harness.create("b.png", "two");
    function rename(
      to: string
    ) {
      return harness.writer.rename({ assetId, to, actor: ACTOR });
    }

    const conflict = await rename("b.png");
    const escape = await rename("../c.png");
    const ignored = await rename(".git/config");
    await harness.projector.flush();

    assert.ok(conflict.val instanceof AssetPathConflictError);
    assert.strictEqual(conflict.val.assetId, taken.assetId);
    assert.ok(escape.val instanceof AssetPathEscapeError);
    assert.ok(ignored.val instanceof AssetPathEscapeError);
    assert.strictEqual(ignored.val.reason, "reserved");
    assert.strictEqual((await harness.lifecycle()).length, 2);
    assert.deepEqual(await harness.files(), { "a.png": "one", "b.png": "two" });
    assert.ok((await rename("a.png")).ok, "its own path");
  });

  test("changing an unknown asset is an error", async() => {
    await using harness = await syncHarness();
    const target = { assetId: "ghost", actor: ACTOR };

    const results = await Promise.all([
      harness.writer.update({ ...target, data: bytes("x") }),
      harness.writer.rename({ ...target, to: "b.png" }),
      harness.writer.remove(target)
    ]);

    assert.ok(results.every(({ val }) => val instanceof UnknownAssetError));
  });
});

describe("AssetWriter — writes", () => {
  test("applies overlapping writes in call order, whatever their size", async() => {
    await using harness = await syncHarness();
    const { assetId } = await harness.create("a.bin", "0");

    await Promise.all([
      harness.update(assetId, "x".repeat(4 * 1024 * 1024)),
      harness.rename(assetId, "b.bin"),
      harness.update(assetId, "1"),
      harness.remove(assetId)
    ]);

    assert.deepEqual(
      (await harness.lifecycle()).map((event) => event.eventType),
      [ASSET_CREATED, ASSET_UPDATED, ASSET_RENAMED, ASSET_UPDATED, ASSET_DELETED]
    );
  });

  test("records the hash its caller already computed", async() => {
    await using harness = await syncHarness();
    const { assetId } = await harness.create("a.png", "one");

    const computed = await harness.update(assetId, "two");
    const given = (await harness.writer.update({
      assetId,
      data: bytes("two"),
      hash: "precomputed",
      actor: ACTOR
    })).unwrap();

    assert.notStrictEqual(Reflect.get(Object(computed.eventData), "hash"), "precomputed");
    assert.strictEqual(Reflect.get(Object(given.eventData), "hash"), "precomputed");
  });

  test("captures its inputs before queueing", async() => {
    await using harness = await syncHarness();
    function actor() {
      return { type: "user" as const, id: "alice" };
    }

    const create = {
      path: "original.bin",
      assetId: "original",
      data: Buffer.from("one"),
      dependencies: [{ id: "dependency", kind: "binary" }],
      actor: actor()
    };
    const creating = harness.writer.create(create);
    create.path = "changed.bin";
    create.assetId = "changed";
    create.data.fill(0);
    create.dependencies[0].id = "changed";
    create.actor.id = "bob";
    const created = (await creating).unwrap();
    await harness.projector.flush();
    assert.strictEqual(created.assetId, "original");
    assert.partialDeepStrictEqual(created.eventData, {
      dependencies: [{ id: "dependency", kind: "binary" }]
    });
    assert.deepEqual(await harness.files(), { "original.bin": "one" });

    const update = {
      assetId: "original",
      data: Buffer.from("two"),
      actor: actor()
    };
    const updating = harness.writer.update(update);
    update.assetId = "changed";
    update.data.fill(0);
    update.actor.id = "bob";
    const updated = (await updating).unwrap();

    const rename = {
      assetId: "original",
      to: "renamed.bin",
      actor: actor()
    };
    const renaming = harness.writer.rename(rename);
    rename.assetId = "missing";
    rename.to = "wrong.bin";
    rename.actor.id = "bob";
    const renamed = (await renaming).unwrap();
    await harness.projector.flush();
    assert.deepEqual(await harness.files(), { "renamed.bin": "two" });

    const remove = {
      assetId: "original",
      actor: actor()
    };
    const removing = harness.writer.remove(remove);
    remove.assetId = "missing";
    remove.actor.id = "bob";
    const removed = (await removing).unwrap();
    assert.strictEqual(harness.projector.desired("original"), null);
    assert.deepEqual(
      [created, updated, renamed, removed].map((event) => event.actor),
      [ACTOR, ACTOR, ACTOR, ACTOR]
    );
  });
});
