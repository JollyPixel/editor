// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import { SqliteDatabase } from "#src/store/SqliteDatabase.ts";

// CONSTANTS
const kSchema = `
  CREATE TABLE parents (id INTEGER PRIMARY KEY);
  CREATE TABLE children (parent_id INTEGER REFERENCES parents (id));
`;

const kIdRowSchema = z.object({
  id: z.number()
});
const kJournalRowSchema = z.object({
  journal_mode: z.string()
});
const kAnyRowSchema = z.record(z.string(), z.unknown());

async function openWithSchema(): Promise<SqliteDatabase> {
  const db = await SqliteDatabase.open();
  db.exec(kSchema);

  return db;
}

function parentIds(
  db: SqliteDatabase
): number[] {
  return db
    .all(kIdRowSchema, "SELECT id FROM parents")
    .map((row) => row.id);
}

describe("SqliteDatabase.transaction", () => {
  test("commits and returns the body result", async() => {
    using db = await openWithSchema();

    const result = db.transaction(() => {
      db.run("INSERT INTO parents (id) VALUES (?)", 1);

      return "done";
    });

    assert.equal(result, "done");
    assert.deepEqual(parentIds(db), [1]);
  });

  test("rolls back and rethrows when the body throws", async() => {
    using db = await openWithSchema();
    const failure = new Error("boom");

    assert.throws(
      () => db.transaction(() => {
        db.run("INSERT INTO parents (id) VALUES (?)", 1);
        throw failure;
      }),
      failure
    );
    assert.equal(db.get(kIdRowSchema, "SELECT id FROM parents"), undefined);
  });
});

describe("SqliteDatabase", () => {
  test("enforces foreign keys", async() => {
    using db = await openWithSchema();

    assert.throws(
      () => db.run("INSERT INTO children (parent_id) VALUES (?)", 7),
      /FOREIGN KEY/
    );
  });

  test("binds fresh parameters each time a query repeats", async() => {
    using db = await openWithSchema();
    db.run("INSERT INTO parents (id) VALUES (?)", 1);
    db.run("INSERT INTO parents (id) VALUES (?)", 2);

    const ids = [2, 1, 3].map(
      (id) => db.get(kIdRowSchema, "SELECT id FROM parents WHERE id = ?", id)?.id
    );

    assert.deepEqual(ids, [2, 1, undefined]);
  });

  test("answers the changes and the inserted row id of a run", async() => {
    using db = await openWithSchema();

    const { changes, lastInsertRowid } = db.run(
      "INSERT INTO parents (id) VALUES (?)",
      7
    );

    assert.equal(changes, 1);
    assert.equal(lastInsertRowid, 7);
  });

  test("answers a repeated query after the schema changes", async() => {
    using db = await openWithSchema();
    db.run("INSERT INTO parents (id) VALUES (?)", 1);
    assert.deepEqual(db.all(kAnyRowSchema, "SELECT * FROM parents"), [{ id: 1 }]);

    db.exec("ALTER TABLE parents ADD COLUMN name TEXT DEFAULT 'root'");

    assert.deepEqual(db.all(kAnyRowSchema, "SELECT * FROM parents"), [{ id: 1, name: "root" }]);
  });

  test("throws when a row does not match its schema", async() => {
    using db = await openWithSchema();
    db.run("INSERT INTO parents (id) VALUES (?)", 1);

    assert.throws(
      () => db.get(kJournalRowSchema, "SELECT id FROM parents"),
      z.ZodError
    );
  });

  test("closes once even when disposed after close", async() => {
    using db = await SqliteDatabase.open();

    db.close();
  });
});

describe("SqliteDatabase.open", () => {
  test("creates the directory and persists to a WAL file", async(t) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "sqlite-"));
    t.after(() => fs.rm(directory, { recursive: true, force: true }));
    const location = path.join(directory, "nested", "state.db");

    const written = await SqliteDatabase.open(location);
    written.exec(kSchema);
    written.run("INSERT INTO parents (id) VALUES (?)", 3);
    written.close();

    using reopened = await SqliteDatabase.open(location);
    assert.equal(
      reopened.get(kJournalRowSchema, "PRAGMA journal_mode")?.journal_mode,
      "wal"
    );
    assert.deepEqual(parentIds(reopened), [3]);
  });

  test("keeps the database files readable by their owner only", {
    skip: process.platform === "win32" && "Windows has no POSIX modes"
  }, async(t) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "sqlite-"));
    t.after(() => fs.rm(directory, { recursive: true, force: true }));
    const location = path.join(directory, "nested", "state.db");
    await fs.mkdir(path.dirname(location), { recursive: true });
    await fs.writeFile(location, "", { mode: 0o644 });

    using db = await SqliteDatabase.open(location);
    db.exec(kSchema);

    for (const file of [location, `${location}-wal`]) {
      assert.equal((await fs.stat(file)).mode & 0o777, 0o600, file);
    }
  });

  test("creates its directory readable by its owner only", {
    skip: process.platform === "win32" && "Windows has no POSIX modes"
  }, async(t) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "sqlite-"));
    t.after(() => fs.rm(directory, { recursive: true, force: true }));
    const location = path.join(directory, "nested", "state.db");

    using _db = await SqliteDatabase.open(location);

    assert.equal((await fs.stat(path.dirname(location))).mode & 0o777, 0o700);
  });
});
