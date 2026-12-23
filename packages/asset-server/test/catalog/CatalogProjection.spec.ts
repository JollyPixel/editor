// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CatalogProjection,
  type CatalogChange
} from "#src/index.ts";
import {
  countingReads,
  syncHarness,
  type SyncHarness
} from "../helpers/backend.ts";
import {
  linkHandler,
  linkReference
} from "../helpers/kinds.ts";

function following(
  harness: SyncHarness
) {
  const projection = new CatalogProjection({ projector: harness.projector });
  projection.load();
  projection.start();
  const changes: CatalogChange[] = [];
  projection.on("changed", (change) => changes.push(change));

  return {
    projection,
    changes,
    [Symbol.dispose]: () => projection.close()
  };
}

describe("CatalogProjection — load", () => {
  test("mirrors the projector without reading the log", async() => {
    await using harness = await syncHarness();
    const { assetId } = await harness.create("a.png", "one");
    await harness.create("b.png", "two");
    const deleted = await harness.create("c.png", "three");
    const updated = await harness.update(assetId, "four");
    await harness.rename(assetId, "z.png");
    await harness.remove(deleted.assetId);

    const counter = countingReads(harness.eventStore);
    const projection = new CatalogProjection({ projector: harness.projector });
    projection.load();

    assert.strictEqual(counter.read, 0);
    assert.strictEqual(projection.size, 2);
    const { assets } = projection.snapshot();
    assert.deepEqual(assets.map(({ path }) => path), ["z.png", "b.png"]);
    assert.strictEqual(
      assets[0].revision,
      (updated.eventData as { hash: string; }).hash
    );
  });
});

describe("CatalogProjection — live changes", () => {
  test("emits one change per lifecycle event until closed", async() => {
    await using harness = await syncHarness();
    using followed = following(harness);
    const { projection, changes } = followed;

    const { assetId } = await harness.create("a.png", "one");
    await harness.remove(assetId);

    assert.deepEqual(
      changes.map(({ eventType, record }) => [eventType, record?.path]),
      [
        ["asset.created", "a.png"],
        ["asset.deleted", undefined]
      ]
    );
    assert.strictEqual(changes[1].record, null);

    projection.close();
    await harness.create("b.png", "two");
    assert.strictEqual(changes.length, 2);
    assert.strictEqual(projection.size, 0);
  });

  test("ignores domain events, malformed events and unknown deletes", async() => {
    await using harness = await syncHarness();
    using followed = following(harness);

    await harness.append("a1", "counter", "counter.incremented", {});
    await harness.append("a1", "binary", "asset.created", { path: "a.png" });
    await harness.append("ghost", "binary", "asset.deleted", {
      path: "gone.png",
      kind: "binary"
    });

    assert.deepEqual(followed.changes, []);
    assert.strictEqual(followed.projection.size, 0);
  });
});

describe("CatalogProjection — dependency index", () => {
  test("follows create, update, rename and delete", async() => {
    await using harness = await syncHarness({ handlers: [linkHandler()] });
    using followed = following(harness);
    const { projection, changes } = followed;
    const { dependencies } = projection;

    const { assetId: map } = await harness.create("map.link", "tex");
    assert.deepEqual(dependencies.listDependencies(map), [linkReference("tex")]);
    assert.deepEqual(
      projection.listDependents("tex").map((record) => record.id.value),
      [map]
    );
    assert.deepEqual(changes.at(-1)?.dependencies, [linkReference("tex")]);

    const { reachRevision } = projection;
    await harness.update(map, "tex");
    assert.strictEqual(projection.reachRevision, reachRevision, "same dependencies");

    await harness.update(map, "other");
    assert.deepEqual(dependencies.listDependents("tex"), []);
    assert.deepEqual(dependencies.listDependents("other"), [map]);

    await harness.rename(map, "renamed.link");
    assert.deepEqual(dependencies.listDependencies(map), [linkReference("other")]);
    assert.deepEqual(changes.at(-1)?.dependencies, [linkReference("other")]);

    await harness.remove(map);
    assert.strictEqual(changes.at(-1)?.dependencies, undefined);
    assert.deepEqual(dependencies.toJSON(), {});
    assert.deepEqual(dependencies.listDependents("other"), []);
  });

  test("a new load forgets the assets deleted since", async() => {
    await using harness = await syncHarness({ handlers: [linkHandler()] });
    const { assetId } = await harness.create("map.link", "tex");
    const projection = new CatalogProjection({ projector: harness.projector });
    projection.load();

    await harness.remove(assetId);
    projection.load();

    assert.strictEqual(projection.size, 0);
    assert.deepEqual(projection.dependencies.toJSON(), {});
  });

  test("a deleted dependency keeps its dependents", async() => {
    await using harness = await syncHarness({ handlers: [linkHandler()] });
    const { assetId: texture } = await harness.create("texture.link", "");
    const { assetId: map } = await harness.create("map.link", texture);
    await harness.remove(texture);

    using followed = following(harness);
    const { dependencies } = followed.projection;

    assert.deepEqual(dependencies.listDependents(texture), [map]);
    assert.deepEqual(dependencies.listDependencies(map), [linkReference(texture)]);
  });
});
