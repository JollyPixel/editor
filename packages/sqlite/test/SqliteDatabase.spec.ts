// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import { tempFolder } from "./helpers/tempFolder.ts";
import { SqliteDatabase } from "#src/index.ts";

// CONSTANTS
const kInsert = "INSERT INTO parents (id) VALUES (?)";
const kIdRowSchema = z.object({
  id: z.number()
});
const kAnyRowSchema = z.record(z.string(), z.unknown());

async function openWithSchema(
  location?: string
): Promise<SqliteDatabase> {
  const db = await SqliteDatabase.open(location);
  db.exec(`
    CREATE TABLE parents (id INTEGER PRIMARY KEY);
    CREATE TABLE children (parent_id INTEGER REFERENCES parents (id));
  `);

  return db;
}

function parents(
  db: SqliteDatabase
): unknown[] {
  return db.all(kAnyRowSchema, "SELECT * FROM parents");
}

describe("SqliteDatabase", () => {
  test("commits a transaction and returns its result, or rolls back and rethrows", async() => {
    using db = await openWithSchema();
    const failure = new Error("boom");

    assert.equal(db.transaction(() => {
      db.run(kInsert, 1);

      return "done";
    }), "done");
    assert.throws(
      () => db.transaction(() => {
        db.run(kInsert, 2);
        throw failure;
      }),
      failure
    );

    assert.deepEqual(parents(db), [{ id: 1 }]);
    db.transaction(() => db.run(kInsert, 3));
  });

  test("rethrows the failure when SQLite already rolled the transaction back", async() => {
    using db = await openWithSchema();
    db.run(kInsert, 1);

    assert.throws(
      () => db.transaction(() => db.run("INSERT OR ROLLBACK INTO parents (id) VALUES (?)", 1)),
      /UNIQUE constraint failed/
    );
  });

  test("enforces foreign keys", async() => {
    using db = await openWithSchema();

    assert.throws(
      () => db.run("INSERT INTO children (parent_id) VALUES (?)", 7),
      /FOREIGN KEY/
    );
  });

  test("answers a repeated query with fresh parameters, and after the schema changes", async() => {
    using db = await openWithSchema();
    const { changes, lastInsertRowid } = db.run(kInsert, 7);
    db.run(kInsert, 8);

    assert.deepEqual([changes, lastInsertRowid], [1, 7]);
    assert.deepEqual(
      [8, 7, 9].map((id) => db.get(kIdRowSchema, "SELECT id FROM parents WHERE id = ?", id)?.id),
      [8, 7, undefined]
    );
    assert.deepEqual(parents(db), [{ id: 7 }, { id: 8 }]);

    db.exec("ALTER TABLE parents ADD COLUMN name TEXT DEFAULT 'root'");

    assert.deepEqual(parents(db), [{ id: 7, name: "root" }, { id: 8, name: "root" }]);
  });

  test("throws when a row does not match its schema", async() => {
    using db = await openWithSchema();
    db.run(kInsert, 1);

    for (const read of [
      () => db.get(z.object({ id: z.string() }), "SELECT id FROM parents"),
      () => db.all(z.object({ id: z.string() }), "SELECT id FROM parents")
    ]) {
      assert.throws(read, z.core.$ZodError);
    }
  });
});

describe("SqliteDatabase.open", () => {
  test("answers what create makes of the database, and closes it when create throws", async(t) => {
    const folder = await tempFolder(t);
    const location = path.join(folder, "state.db");
    using store = await SqliteDatabase.open(location, (db) => {
      db.exec("PRAGMA user_version = 3");

      return db;
    });
    assert.equal(store.userVersion, 3);
    store.close();

    const failure = new Error("boom");
    await assert.rejects(
      SqliteDatabase.open(location, (db) => {
        assert.equal(db.userVersion, 3);
        throw failure;
      }),
      failure
    );
    assert.deepEqual(await fs.readdir(folder), ["state.db"]);
  });

  test("creates the directory and persists to a WAL file, closed once", async(t) => {
    const location = path.join(await tempFolder(t), "nested", "state.db");
    const written = await openWithSchema(location);
    written.run(kInsert, 3);
    assert.equal(written.isOpen, true);
    written.close();
    written.close();
    assert.equal(written.isOpen, false);

    using reopened = await SqliteDatabase.open(location);

    assert.deepEqual(reopened.get(kAnyRowSchema, "PRAGMA journal_mode"), { journal_mode: "wal" });
    assert.deepEqual(parents(reopened), [{ id: 3 }]);
  });

  test("keeps its directory and files to their owner, tightening an existing file", {
    skip: process.platform === "win32" && "Windows has no POSIX modes"
  }, async(t) => {
    const folder = await tempFolder(t);
    const existing = path.join(folder, "existing.db");
    await fs.writeFile(existing, "", { mode: 0o644 });

    for (const location of [existing, path.join(folder, "nested", "state.db")]) {
      using _db = await openWithSchema(location);

      for (const file of [location, `${location}-wal`]) {
        assert.equal((await fs.stat(file)).mode & 0o777, 0o600, file);
      }
    }
    assert.equal((await fs.stat(path.join(folder, "nested"))).mode & 0o777, 0o700);
  });
});
