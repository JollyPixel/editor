// Import Node.js Dependencies
import type { SQLInputValue } from "node:sqlite";

// Import Third-party Dependencies
import {
  IN_MEMORY_LOCATION,
  SqliteDatabase
} from "@jolly-pixel/accounts/node";
import type * as EventStore from "@jolly-pixel/event-store";
import * as z from "zod";

// Import Internal Dependencies
import {
  actorKey,
  entryAssetId,
  entryVersions,
  parseActor,
  type AuditEntry,
  type AuditRecord
} from "./AuditEntry.ts";
import { migrateLegacyEvents } from "./legacyAuditEvents.ts";
import {
  AUDIT_ROW_CATEGORIES,
  auditSpan
} from "../auditRows.ts";
import {
  ACCOUNTS_CATEGORY,
  type AuditFilter
} from "../api.ts";

// CONSTANTS
export const AUDIT_DATABASE_FILE = "audit.db";
export const AUDIT_STATE_IGNORES = [
  AUDIT_DATABASE_FILE,
  `${AUDIT_DATABASE_FILE}-journal`,
  `${AUDIT_DATABASE_FILE}-wal`,
  `${AUDIT_DATABASE_FILE}-shm`
];
const kSchema = `
CREATE TABLE IF NOT EXISTS audit_rows (
  row_id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  category TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  asset_id TEXT,
  from_version INTEGER,
  to_version INTEGER,
  entry TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_rows (at, row_id);
CREATE INDEX IF NOT EXISTS idx_audit_category ON audit_rows (category, at, row_id);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_rows (actor_key, at, row_id);
CREATE INDEX IF NOT EXISTS idx_audit_asset ON audit_rows (asset_id, at, row_id);
`;
const kKeptVersions = "(from_version IS NOT NULL OR to_version IS NOT NULL)";
const kStoredRowSchema = z.object({
  row_id: z.number(),
  at: z.number(),
  entry: z.string()
});
const kStoredActorSchema = z.object({
  actor: z.string()
});
const kStoredVersionsSchema = z.object({
  asset_id: z.string(),
  from_version: z.number().nullable(),
  to_version: z.number().nullable()
});

export interface AuditSelection extends AuditFilter {
  withoutAccounts: boolean;
}

export interface AuditPosition {
  at: number;
  id: number;
}

export interface KeptVersion {
  assetId: string;
  version: number;
}

export type PagedRecord = AuditRecord & AuditPosition;

interface WhereClause {
  sql: string;
  parameters: SQLInputValue[];
}

export class AuditLog implements Disposable {
  static async open(
    location: string | null
  ): Promise<AuditLog> {
    const db = await SqliteDatabase.open(location ?? IN_MEMORY_LOCATION);
    db.exec(kSchema);
    const log = new AuditLog(db);
    db.transaction(
      () => migrateLegacyEvents(db, (entry) => log.record(entry))
    );

    return log;
  }

  #db: SqliteDatabase;

  private constructor(
    db: SqliteDatabase
  ) {
    this.#db = db;
  }

  record(
    entry: AuditEntry
  ): number {
    const { start, end } = auditSpan(entry);
    const versions = entryVersions(entry);
    const { lastInsertRowid } = this.#db.run(
      `INSERT INTO audit_rows (
        at, started_at, category, actor_key, asset_id,
        from_version, to_version, entry
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      end,
      start,
      AUDIT_ROW_CATEGORIES[entry.type],
      actorKey(entry.actor),
      entryAssetId(entry),
      versions.from,
      versions.to,
      JSON.stringify(entry)
    );

    return Number(lastInsertRowid);
  }

  revise(
    record: AuditRecord
  ): void {
    const { start, end } = auditSpan(record.entry);
    const versions = entryVersions(record.entry);
    this.#db.run(
      `UPDATE audit_rows
      SET at = ?, started_at = ?, from_version = ?, to_version = ?, entry = ?
      WHERE row_id = ?`,
      end,
      start,
      versions.from,
      versions.to,
      JSON.stringify(record.entry),
      record.id
    );
  }

  page(
    selection: AuditSelection,
    limit: number,
    after?: AuditPosition
  ): PagedRecord[] {
    const where = whereClause(selection, after);
    const rows = this.#db.all(
      kStoredRowSchema,
      `SELECT row_id, at, entry
      FROM audit_rows
      ${where.sql}
      ORDER BY at DESC, row_id DESC
      LIMIT ?`,
      ...where.parameters,
      limit
    );

    return rows.map((row) => {
      return {
        id: row.row_id,
        at: row.at,
        entry: JSON.parse(row.entry) as AuditEntry
      };
    });
  }

  actors(
    selection: AuditSelection
  ): EventStore.Actor[] {
    const where = whereClause(selection);
    const rows = this.#db.all(
      kStoredActorSchema,
      `SELECT json_extract(entry, '$.actor') AS actor
      FROM audit_rows
      ${where.sql}
      GROUP BY actor_key`,
      ...where.parameters
    );

    return rows.map((row) => parseActor(row.actor));
  }

  references(
    kept: KeptVersion
  ): boolean {
    const row = this.#db.get(
      z.unknown(),
      `SELECT 1 FROM audit_rows
      WHERE asset_id = ? AND (from_version = ? OR to_version = ?)
      LIMIT 1`,
      kept.assetId,
      kept.version,
      kept.version
    );

    return row !== undefined;
  }

  prune(
    before: number
  ): KeptVersion[] {
    return this.#db.transaction(() => {
      const versions = this.#versionsBefore(before);
      this.#db.run("DELETE FROM audit_rows WHERE at < ?", before);

      return versions;
    });
  }

  forgetVersions(
    before: number
  ): KeptVersion[] {
    return this.#db.transaction(() => {
      const versions = this.#versionsBefore(before);
      this.#db.run(
        `UPDATE audit_rows
        SET from_version = NULL, to_version = NULL,
          entry = json_set(entry, '$.versions.from', NULL, '$.versions.to', NULL)
        WHERE at < ? AND ${kKeptVersions}`,
        before
      );

      return versions;
    });
  }

  close(): void {
    this.#db.close();
  }

  [Symbol.dispose](): void {
    this.close();
  }

  #versionsBefore(
    before: number
  ): KeptVersion[] {
    const rows = this.#db.all(
      kStoredVersionsSchema,
      `SELECT asset_id, from_version, to_version FROM audit_rows
      WHERE at < ? AND ${kKeptVersions}`,
      before
    );

    return rows.flatMap((row) => [row.from_version, row.to_version]
      .filter((version) => version !== null)
      .map((version) => {
        return {
          assetId: row.asset_id,
          version
        };
      }));
  }
}

function whereClause(
  selection: AuditSelection,
  after?: AuditPosition
): WhereClause {
  const conditions: string[] = [];
  const parameters: SQLInputValue[] = [];
  function filter(
    condition: string,
    ...values: SQLInputValue[]
  ): void {
    conditions.push(condition);
    parameters.push(...values);
  }

  if (selection.withoutAccounts) {
    filter("category <> ?", ACCOUNTS_CATEGORY);
  }
  if (selection.category !== undefined) {
    filter("category = ?", selection.category);
  }
  if (selection.actor !== undefined) {
    filter("actor_key = ?", selection.actor);
  }
  if (selection.asset !== undefined) {
    filter("asset_id = ?", selection.asset);
  }
  if (selection.from !== undefined) {
    filter("at >= ?", selection.from);
  }
  if (selection.to !== undefined) {
    filter("started_at <= ?", selection.to);
  }
  if (after !== undefined) {
    filter("(at, row_id) < (?, ?)", after.at, after.id);
  }

  return {
    sql: conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`,
    parameters
  };
}
