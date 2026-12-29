// Import Third-party Dependencies
import { SqliteDatabase } from "@jolly-pixel/sqlite";
import * as z from "zod/mini";

// Import Internal Dependencies
import { SQL_SCHEMA } from "./schema.ts";

// CONSTANTS
const kIncrementalVacuum = 2;
const kVacuumRowSchema = z.object({
  auto_vacuum: z.number()
});
const kColumnRowSchema = z.object({
  name: z.string()
});

export function openEventDatabase(
  location?: string
): Promise<SqliteDatabase> {
  return SqliteDatabase.open(location, (db) => {
    const vacuum = db.get(kVacuumRowSchema, "PRAGMA auto_vacuum");
    if (vacuum?.auto_vacuum !== kIncrementalVacuum) {
      db.exec("PRAGMA auto_vacuum = INCREMENTAL; VACUUM;");
    }
    db.exec(SQL_SCHEMA);
    const columns = db.all(kColumnRowSchema, "PRAGMA table_info(events)");
    if (!columns.some((column) => column.name === "event_bytes")) {
      db.exec("ALTER TABLE events ADD COLUMN event_bytes BLOB");
    }

    return db;
  });
}
