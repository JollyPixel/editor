// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { tempFolder } from "./helpers/tempFolder.ts";
import {
  databaseFiles,
  SqliteDatabase
} from "#src/index.ts";

test("databaseFiles names every file SQLite keeps for an open database", async(t) => {
  const folder = await tempFolder(t);
  using db = await SqliteDatabase.open(path.join(folder, "state.db"));
  db.exec("CREATE TABLE parents (id INTEGER PRIMARY KEY)");

  const files = databaseFiles("state.db");

  assert.deepEqual(files, ["state.db", "state.db-journal", "state.db-wal", "state.db-shm"]);
  const written = await fs.readdir(folder);
  assert.ok(written.length > 1);
  assert.deepEqual(written.filter((file) => !files.includes(file)), []);
});
