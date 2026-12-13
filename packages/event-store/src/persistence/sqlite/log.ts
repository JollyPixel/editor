// Import Node.js Dependencies
import type { SQLInputValue } from "node:sqlite";

// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import type {
  AppendInput,
  CompactOptions,
  CompactReport,
  Event,
  EventPosition,
  ListAllOptions,
  ListFromCheckpointsOptions
} from "../../EventStore.ts";
import type { EventLog } from "../EventLog.ts";
import { EventRecord } from "../EventRecord.ts";
import { EventVersionConflictError } from "../errors/EventVersionConflictError.ts";
import type { SqliteDatabase } from "./database.ts";
import { SqliteTagTable } from "./tags.ts";
import {
  escapeGlob,
  sqlPlaceholders
} from "./sql.ts";

// CONSTANTS
const kEventColumnNames = [
  "event_id",
  "asset_type",
  "asset_id",
  "event_type",
  "event_data",
  "event_bytes",
  "event_version",
  "actor",
  "created_at"
];
const kEventColumns = kEventColumnNames.join(", ");
const kAliasedEventColumns = kEventColumnNames
  .map((column) => `e.${column}`)
  .join(", ");
const kEventRowSchema = z.object({
  event_id: z.number(),
  asset_type: z.string(),
  asset_id: z.string(),
  event_type: z.string(),
  event_data: z.string(),
  event_bytes: z.nullable(z.instanceof(Uint8Array)),
  event_version: z.number(),
  actor: z.string(),
  created_at: z.string()
});
const kInsertedRowSchema = z.object({
  event_id: z.number(),
  event_version: z.number()
});
const kAssetCountSchema = z.object({
  assets: z.number()
});
const kVersionSchema = z.object({
  version: z.number()
});

type EventRow = z.infer<typeof kEventRowSchema>;

interface SqlFragment {
  sql: string;
  parameters: SQLInputValue[];
}

export class SqliteEventLog implements EventLog {
  #database: SqliteDatabase;
  readonly tags: SqliteTagTable;

  constructor(
    database: SqliteDatabase
  ) {
    this.#database = database;
    this.tags = new SqliteTagTable(database);
  }

  async insert(
    input: AppendInput
  ): Promise<Event> {
    this.#database.assertOpen();

    const { assetId, expectedVersion } = input;
    const record = EventRecord.encode(input);

    const row = this.#database.get(
      kInsertedRowSchema,
      `INSERT INTO events (asset_type, asset_id, event_type, event_data,
           event_bytes, event_version, actor, created_at)
         SELECT ?, ?, ?, ?, ?, head.version + 1, ?, ?
         FROM (
           SELECT COALESCE((
             SELECT event_version
             FROM events
             WHERE asset_id = ?
             ORDER BY event_version DESC
             LIMIT 1
           ), 0) AS version
         ) head
         WHERE ? IS NULL OR head.version = ?
         RETURNING event_id, event_version`,
      record.assetType,
      assetId,
      record.eventType,
      record.eventDataJson,
      record.eventBytes,
      record.actorJson,
      record.createdAt,
      assetId,
      expectedVersion ?? null,
      expectedVersion ?? null
    );
    if (row === undefined && expectedVersion !== undefined) {
      throw new EventVersionConflictError(
        assetId,
        expectedVersion,
        this.#head(assetId)
      );
    }
    if (row === undefined) {
      throw new Error("insert did not return the stored event");
    }

    return record.toEvent({
      eventId: row.event_id,
      eventVersion: row.event_version
    });
  }

  async get(
    assetId: string,
    eventVersion: number
  ): Promise<Event | undefined> {
    const [event] = this.#query(
      `SELECT ${kEventColumns}
       FROM events
       WHERE asset_id = ? AND event_version = ?`,
      assetId,
      eventVersion
    );

    return event;
  }

  async list(
    assetId: string,
    fromVersion = 0
  ): Promise<Event[]> {
    return this.#query(
      `SELECT ${kEventColumns}
       FROM events
       WHERE asset_id = ? AND event_version > ?
       ORDER BY event_version ASC`,
      assetId,
      fromVersion
    );
  }

  async listAll(
    options: ListAllOptions = {}
  ): Promise<Event[]> {
    const {
      fromEventId = 0,
      beforeEventId,
      eventTypePrefix,
      limit,
      newestFirst = false
    } = options;

    const conditions = ["event_id > ?"];
    const parameters: SQLInputValue[] = [fromEventId];
    if (beforeEventId !== undefined) {
      conditions.push("event_id < ?");
      parameters.push(beforeEventId);
    }
    if (eventTypePrefix !== undefined) {
      conditions.push("event_type GLOB ?");
      parameters.push(`${escapeGlob(eventTypePrefix)}*`);
    }
    if (limit !== undefined) {
      parameters.push(limit);
    }

    return this.#query(
      `SELECT ${kEventColumns}
       FROM events
       WHERE ${conditions.join(" AND ")}
       ORDER BY event_id ${newestFirst ? "DESC" : "ASC"}
       ${limit === undefined ? "" : "LIMIT ?"}`,
      ...parameters
    );
  }

  async listFromCheckpoints(
    options: ListFromCheckpointsOptions
  ): Promise<Event[]> {
    const {
      checkpointEventTypes,
      eventTypePrefix,
      assetId
    } = options;

    const heads = this.#checkpointHeads(checkpointEventTypes, assetId);
    const { source, conditions, parameters, order } = assetId === undefined ?
      {
        source: "events e LEFT JOIN heads h ON h.asset_id = e.asset_id",
        conditions: ["e.event_version >= COALESCE(h.head, 0)"],
        parameters: [...heads.parameters],
        order: "e.event_id"
      } :
      {
        source: "events e",
        conditions: [
          "e.asset_id = ?",
          "e.event_version >= COALESCE((SELECT head FROM heads), 0)"
        ],
        parameters: [...heads.parameters, assetId],
        order: "e.event_version"
      };
    if (eventTypePrefix !== undefined) {
      conditions.push("e.event_type GLOB ?");
      parameters.push(`${escapeGlob(eventTypePrefix)}*`);
    }

    return this.#query(
      `${heads.sql}
       SELECT ${kAliasedEventColumns}
       FROM ${source}
       WHERE ${conditions.join(" AND ")}
       ORDER BY ${order} ASC`,
      ...parameters
    );
  }

  async compact(
    options: CompactOptions
  ): Promise<CompactReport> {
    const {
      checkpointEventTypes,
      reclaim = true,
      assetId
    } = options;

    const heads = this.#checkpointHeads(checkpointEventTypes, assetId);
    const counted = this.#database.get(
      kAssetCountSchema,
      `${heads.sql}
       SELECT COUNT(*) AS assets
       FROM heads`,
      ...heads.parameters
    );
    const removed = this.#database.run(
      `${heads.sql}
       DELETE FROM events
       WHERE event_id IN (
         SELECT e.event_id
         FROM events e
         JOIN heads h ON h.asset_id = e.asset_id
         WHERE e.event_version < h.head
           AND NOT EXISTS (
             SELECT 1 FROM tags t
             WHERE t.asset_id = e.asset_id
               AND t.event_version = e.event_version
           )
           AND NOT EXISTS (
             SELECT 1 FROM json_each(?) k
             WHERE k.value ->> '$.assetId' = e.asset_id
               AND k.value ->> '$.eventVersion' = e.event_version
           )
       )`,
      ...heads.parameters,
      JSON.stringify(keptPositions(options.keep))
    );

    if (reclaim && removed > 0) {
      this.#database.reclaim();
    }

    return {
      removed,
      assets: counted?.assets ?? 0
    };
  }

  async close(): Promise<void> {
    this.#database.close();
  }

  #head(
    assetId: string
  ): number {
    const row = this.#database.get(
      kVersionSchema,
      `SELECT COALESCE(MAX(event_version), 0) AS version
       FROM events
       WHERE asset_id = ?`,
      assetId
    );

    return row?.version ?? 0;
  }

  #checkpointHeads(
    eventTypes: readonly string[],
    assetId: string | undefined
  ): SqlFragment {
    const parameters: SQLInputValue[] = [...eventTypes];
    let assetCondition = "";
    if (assetId !== undefined) {
      assetCondition = "AND asset_id = ?";
      parameters.push(assetId);
    }

    return {
      sql: `WITH heads AS (
         SELECT asset_id, MAX(event_version) AS head
         FROM events
         WHERE event_type IN (${sqlPlaceholders(eventTypes)}) ${assetCondition}
         GROUP BY asset_id
       )`,
      parameters
    };
  }

  #query(
    sql: string,
    ...parameters: SQLInputValue[]
  ): Event[] {
    return this.#database
      .all(kEventRowSchema, sql, ...parameters)
      .map((row) => toEvent(row));
  }
}

function toEvent(
  row: EventRow
): Event {
  const record = new EventRecord({
    assetType: row.asset_type,
    assetId: row.asset_id,
    eventType: row.event_type,
    eventDataJson: row.event_data,
    eventBytes: row.event_bytes,
    actorJson: row.actor,
    createdAt: row.created_at
  });

  return record.toEvent({
    eventId: row.event_id,
    eventVersion: row.event_version
  });
}

function keptPositions(
  keep: Iterable<EventPosition> = []
): EventPosition[] {
  return Array.from(keep, ({ assetId, eventVersion }) => {
    return {
      assetId,
      eventVersion
    };
  });
}
