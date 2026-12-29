// Import Node.js Dependencies
import { randomBytes } from "node:crypto";
import path from "node:path";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  ReplicatedDatabase,
  type ReplicatedDatabaseOptions,
  type SqliteDatabase
} from "#src/index.ts";
import { MemoryReplicaClient } from "./MemoryReplicaClient.ts";
import { tempFolder } from "./tempFolder.ts";

// CONSTANTS
const kNever = 60 * 60_000;
const kNoteSchema = z.object({
  name: z.string()
});
const kPageSchema = z.object({
  result: z.string()
});

export interface Site {
  location: string;
  client: MemoryReplicaClient;
  open(
    options?: Partial<ReplicatedDatabaseOptions>
  ): Promise<ReplicatedDatabase>;
}

export async function site(
  t: TestContext,
  client = new MemoryReplicaClient()
): Promise<Site> {
  const location = path.join(await tempFolder(t), "state", "events.db");

  return {
    location,
    client,
    async open(options = {}) {
      const replicated = await ReplicatedDatabase.open(location, {
        client,
        syncIntervalMs: kNever,
        onError: (error) => assert.ifError(error),
        ...options
      });
      replicated.database.exec(
        "CREATE TABLE IF NOT EXISTS notes (name TEXT NOT NULL, body BLOB)"
      );

      return replicated;
    }
  };
}

export function write(
  { database }: ReplicatedDatabase,
  name: string,
  bytes = 0
): void {
  database.run(
    "INSERT INTO notes (name, body) VALUES (?, ?)",
    name,
    randomBytes(bytes)
  );
}

export function notes(
  database: SqliteDatabase
): string[] {
  return database
    .all(kNoteSchema, "SELECT name FROM notes ORDER BY rowid")
    .map(({ name }) => name);
}

export async function restoredNotes(
  t: TestContext,
  client: MemoryReplicaClient
): Promise<string[]> {
  const elsewhere = await site(t, client);
  await using replicated = await elsewhere.open();
  assert.deepEqual(
    replicated.database.all(kPageSchema, "SELECT integrity_check AS result FROM pragma_integrity_check"),
    [{ result: "ok" }]
  );

  return notes(replicated.database);
}
