// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Import Third-party Dependencies
import { SqliteDatabase } from "@jolly-pixel/sqlite";

// Import Internal Dependencies
import {
  EventTagConflictError,
  persistence
} from "#src/index.ts";
import {
  append,
  CHECKPOINTS,
  tag,
  tagInput
} from "../helpers/backends.ts";

// CONSTANTS
const kLegacySchema = `
  CREATE TABLE events (
    event_id INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_type TEXT NOT NULL,
    asset_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    event_data TEXT NOT NULL,
    event_version INTEGER NOT NULL,
    actor TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (asset_id, event_version)
  );
  INSERT INTO events (asset_type, asset_id, event_type, event_data,
    event_version, actor, created_at)
  VALUES ('texture', 'a1', 'stroke', '{"x":1}', 1, '{"type":"system","source":"legacy"}', 'now');
`;

function databaseFile(
  t: TestContext
): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "event-store-"));
  t.after(
    () => fs.rmSync(root, { force: true, recursive: true })
  );

  return path.join(root, "events.db");
}

function pragma(
  db: DatabaseSync,
  name: string
): unknown {
  return db.prepare(`PRAGMA ${name}`).get()?.[name];
}

describe("SqliteEventStore", () => {
  test("creates its folders and a WAL file with incremental vacuum", async(t) => {
    const file = path.join(path.dirname(databaseFile(t)), ".state", "nested", "events.db");
    const store = await persistence.sqlite(file);
    await store.close();

    using db = new DatabaseSync(file);
    assert.strictEqual(pragma(db, "journal_mode"), "wal");
    assert.strictEqual(pragma(db, "auto_vacuum"), 2);
  });

  test("two connections on one file keep versions unique, as its schema does", async(t) => {
    const file = databaseFile(t);
    await using first = await persistence.sqlite(file);
    await using second = await persistence.sqlite(file);

    const events = [
      await append(first, "a1", { writer: "first" }),
      await append(second, "a1", { writer: "second" })
    ];

    assert.deepEqual(events.map((event) => event.eventVersion), [1, 2]);
    assert.deepEqual(await first.reader.list("a1"), events);
    using db = new DatabaseSync(file);
    assert.throws(
      () => db.exec("UPDATE events SET event_version = 1"),
      /UNIQUE constraint failed: events.asset_id, events.event_version/
    );
  });

  test("upgrades a file made before tags, event_bytes and incremental vacuum", async(t) => {
    const file = databaseFile(t);
    const legacy = new DatabaseSync(file);
    legacy.exec(kLegacySchema);
    legacy.close();

    const first = await persistence.sqlite(file);
    await append(first, "a1", { pixels: new Uint8Array([7]) });
    const created = await tag(first, "a1", "v1");
    await first.close();

    await using second = await persistence.sqlite(file);
    assert.deepEqual(
      (await second.reader.list("a1")).map((event) => event.eventData),
      [{ x: 1 }, { pixels: new Uint8Array([7]) }]
    );
    assert.deepEqual(await second.tags.list(), [created]);
    using db = new DatabaseSync(file);
    assert.strictEqual(pragma(db, "auto_vacuum"), 2);
  });

  test("reclaims compacted pages unless told not to", async(t) => {
    const file = databaseFile(t);
    await using store = await persistence.sqlite(file);
    using db = new DatabaseSync(file);
    const payload = "x".repeat(64 * 1024);
    await append(store, "a1", payload, "asset.created");
    await append(store, "a1", payload, "asset.updated");

    await store.compact({ checkpointEventTypes: CHECKPOINTS, reclaim: false });
    assert.notStrictEqual(pragma(db, "freelist_count"), 0);

    await append(store, "a1", payload, "asset.updated");
    await store.compact({ checkpointEventTypes: CHECKPOINTS });
    assert.strictEqual(pragma(db, "freelist_count"), 0);
  });

  test("stores Uint8Array values raw in event_bytes, and refuses a range outside them", async(t) => {
    const file = databaseFile(t);
    await using store = await persistence.sqlite(file);
    using db = new DatabaseSync(file);
    await append(store, "a1", {
      pixels: new Uint8Array([0, 1]),
      heights: new Uint8Array([254, 255])
    });

    const row = db.prepare("SELECT event_data, event_bytes FROM events").get();
    assert.strictEqual(row?.event_data, "{\"pixels\":{\"$bytes\":[0,2]},\"heights\":{\"$bytes\":[2,2]}}");
    assert.deepEqual(row.event_bytes, new Uint8Array([0, 1, 254, 255]));

    const update = db.prepare("UPDATE events SET event_data = ?");
    for (const range of ["[2,3]", "[-1,1]", "[1,-1]", "[0.5,1]", "[0,0.5]", "[0]", "[0,1,2]", "\"AAEC\""]) {
      update.run(`{"$bytes":${range}}`);
      await assert.rejects(store.reader.list("a1"), RangeError, range);
    }
    db.exec("UPDATE events SET event_data = '{\"$bytes\":[0,0]}', event_bytes = NULL");
    await assert.rejects(store.reader.list("a1"), RangeError);
  });

  test("keeps its events in a database that is already open", async(t) => {
    const file = databaseFile(t);
    using db = await SqliteDatabase.open(file);
    {
      await using store = await persistence.sqlite(db);
      await append(store, "a1");
      assert.strictEqual(db.isOpen, true);
    }

    await using store = await persistence.sqlite(file);
    assert.strictEqual((await store.reader.list("a1")).length, 1);
  });

  test("appends without holding a read that keeps the WAL growing", async(t) => {
    const file = databaseFile(t);
    await using store = await persistence.sqlite(file);
    for (let index = 0; index < 600; index++) {
      await append(store, "a1", { body: "x".repeat(8_000) });
    }

    assert.ok(fs.statSync(`${file}-wal`).size < 6 * 1024 * 1024);
  });

  test("a tag failure other than a taken name is not reported as a conflict", async(t) => {
    const file = databaseFile(t);
    await using store = await persistence.sqlite(file);
    await append(store, "a1");
    using db = new DatabaseSync(file);
    db.exec("DROP TABLE tags");

    const { val: error } = await store.tags.create(tagInput("a1", "v1"));

    assert.ok(error instanceof Error && !(error instanceof EventTagConflictError));
    assert.match(error.message, /no such table: tags/);
  });
});
