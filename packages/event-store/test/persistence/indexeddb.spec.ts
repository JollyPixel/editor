// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { openDB } from "idb";

// Import Internal Dependencies
import { persistence } from "#src/index.ts";
import {
  append,
  appendInput,
  CHECKPOINTS,
  tag
} from "../helpers/backends.ts";

describe("IndexedDbEventStore", () => {
  test("an append reaches a second connection before the first one closes", async() => {
    const name = crypto.randomUUID();
    await using first = await persistence.indexeddb({ name });
    const event = await append(first, "a1", { x: 1 });

    await using second = await persistence.indexeddb({ name });

    assert.deepEqual(await second.reader.listAll(), [event]);
  });

  test("a reopened store resumes from the events and tags it was closed with", async() => {
    const name = crypto.randomUUID();
    const first = await persistence.indexeddb({ name });
    await append(first, "a1", { revision: 1 }, "asset.created");
    await append(first, "a1");
    const updated = await append(first, "a1", { pixels: new Uint8Array([0, 1, 255]) }, "asset.updated");
    const other = await append(first, "a2", { x: 2 });
    const kept = await tag(first, "a1", "kept", 3);
    await tag(first, "a1", "deleted", 3);
    await first.tags.delete("a1", "deleted");
    await first.compact({ checkpointEventTypes: CHECKPOINTS });
    await first.close();

    await using second = await persistence.indexeddb({ name });

    assert.deepEqual(await second.reader.listAll(), [updated, other]);
    assert.deepEqual(await second.tags.list(), [kept]);
    const next = await append(second, "a1");
    assert.deepEqual([next.eventId, next.eventVersion], [5, 4]);
  });

  test("an append fails once another connection deletes the database", async() => {
    const name = crypto.randomUUID();
    await using store = await persistence.indexeddb({ name });
    const event = await append(store, "a1");

    await persistence.indexeddb.destroy({ name });

    assert.strictEqual((await store.writer.append(appendInput("a1"))).ok, false);
    assert.deepEqual(await store.reader.list("a1"), [event]);
    await using recreated = await persistence.indexeddb({ name });
    assert.deepEqual(await recreated.reader.listAll(), []);
  });

  test("closes the connection with the store, or when the database cannot be loaded", async(t) => {
    const name = crypto.randomUUID();
    (await openDB(name, 1)).close();
    const store = await persistence.indexeddb({ name: crypto.randomUUID() });
    const close = t.mock.method(IDBDatabase.prototype, "close");

    await store.close();
    assert.strictEqual(close.mock.callCount(), 1);

    await assert.rejects(persistence.indexeddb({ name }), { name: "NotFoundError" });
    assert.strictEqual(close.mock.callCount(), 2);
  });
});
