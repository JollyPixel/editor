// Import Third-party Dependencies
import type { SqliteDatabase } from "@jolly-pixel/sqlite";
import * as z from "zod/mini";

// Import Internal Dependencies
import type {
  EventTag,
  EventTagInput
} from "../../EventStore.ts";
import type { TagLog } from "../EventLog.ts";
import { TagRecord } from "../TagRecord.ts";
import { EventTagConflictError } from "../errors/EventTagConflictError.ts";
import { UnknownEventError } from "../errors/UnknownEventError.ts";

// CONSTANTS
const kUniqueConstraintFailed = 2067;
const kTagColumns = [
  "asset_id",
  "name",
  "event_version",
  "message",
  "actor",
  "created_at"
].join(", ");
const kTagRowSchema = z.object({
  asset_id: z.string(),
  name: z.string(),
  event_version: z.number(),
  message: z.nullable(z.string()),
  actor: z.string(),
  created_at: z.string()
});

type TagRow = z.infer<typeof kTagRowSchema>;

export class SqliteTagTable implements TagLog {
  #database: SqliteDatabase;

  constructor(
    database: SqliteDatabase
  ) {
    this.#database = database;
  }

  async insert(
    input: EventTagInput
  ): Promise<EventTag> {
    const record = TagRecord.encode(input);
    if (this.#insertRow(record) === 0) {
      throw new UnknownEventError(
        record.assetId,
        record.eventVersion
      );
    }

    return record.toEventTag();
  }

  async get(
    assetId: string,
    name: string
  ): Promise<EventTag | undefined> {
    const row = this.#database.get(
      kTagRowSchema,
      `SELECT ${kTagColumns}
       FROM tags
       WHERE asset_id = ? AND name = ?`,
      assetId,
      name
    );

    return row === undefined ? undefined : toTag(row);
  }

  async list(
    assetId?: string
  ): Promise<EventTag[]> {
    return this.#database
      .all(
        kTagRowSchema,
        `SELECT ${kTagColumns}
         FROM tags
         WHERE ? IS NULL OR asset_id = ?
         ORDER BY tag_id ASC`,
        assetId ?? null,
        assetId ?? null
      )
      .map((row) => toTag(row));
  }

  async delete(
    assetId: string,
    name: string
  ): Promise<boolean> {
    const { changes } = this.#database.run(
      "DELETE FROM tags WHERE asset_id = ? AND name = ?",
      assetId,
      name
    );

    return Number(changes) > 0;
  }

  #insertRow(
    record: TagRecord
  ): number {
    try {
      const { changes } = this.#database.run(
        `INSERT INTO tags (asset_id, name, event_version, message, actor,
             created_at)
           SELECT ?, ?, ?, ?, ?, ?
           WHERE EXISTS (
             SELECT 1 FROM events
             WHERE asset_id = ? AND event_version = ?
           )`,
        record.assetId,
        record.name,
        record.eventVersion,
        record.message,
        record.actorJson,
        record.createdAt,
        record.assetId,
        record.eventVersion
      );

      return Number(changes);
    }
    catch (error) {
      const isUniqueViolation = error instanceof Error &&
        "errcode" in error &&
        error.errcode === kUniqueConstraintFailed;
      if (isUniqueViolation) {
        throw new EventTagConflictError(
          record.assetId,
          record.name,
          { cause: error }
        );
      }
      throw error;
    }
  }
}

function toTag(
  row: TagRow
): EventTag {
  const record = new TagRecord({
    assetId: row.asset_id,
    name: row.name,
    eventVersion: row.event_version,
    message: row.message,
    actorJson: row.actor,
    createdAt: row.created_at
  });

  return record.toEventTag();
}
