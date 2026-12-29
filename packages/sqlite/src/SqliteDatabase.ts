// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import type {
  DatabaseSync,
  SQLInputValue,
  StatementResultingChanges,
  StatementSync
} from "node:sqlite";

// Import Third-party Dependencies
import * as z from "zod/mini";

// CONSTANTS
export const IN_MEMORY_LOCATION = ":memory:";
const kOwnerOnlyDirectoryMode = 0o700;
const kOwnerOnlyFileMode = 0o600;
const kUserVersionSchema = z.object({
  user_version: z.number()
});

export class SqliteDatabase implements Disposable {
  static async open(
    location?: string
  ): Promise<SqliteDatabase>;
  static async open<TStore>(
    location: string | undefined,
    create: (db: SqliteDatabase) => TStore
  ): Promise<TStore>;
  static async open(
    location: string = IN_MEMORY_LOCATION,
    create: (db: SqliteDatabase) => unknown = (db) => db
  ): Promise<unknown> {
    const { DatabaseSync } = await import("node:sqlite");
    if (location !== IN_MEMORY_LOCATION) {
      await fs.mkdir(
        path.dirname(location),
        {
          recursive: true,
          mode: kOwnerOnlyDirectoryMode
        }
      );
      await using file = await fs.open(
        location,
        "a",
        kOwnerOnlyFileMode
      );
      await file.chmod(kOwnerOnlyFileMode);
    }

    const db = new SqliteDatabase(new DatabaseSync(location));
    try {
      if (location !== IN_MEMORY_LOCATION) {
        db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
      }

      return create(db);
    }
    catch (error) {
      db.close();

      throw error;
    }
  }

  #db: DatabaseSync;
  #statements = new Map<string, StatementSync>();

  constructor(
    db: DatabaseSync
  ) {
    this.#db = db;
    this.#db.exec("PRAGMA foreign_keys = ON;");
  }

  get isOpen(): boolean {
    return this.#db.isOpen;
  }

  get userVersion(): number {
    return this.get(kUserVersionSchema, "PRAGMA user_version")?.user_version ?? 0;
  }

  exec(
    sql: string
  ): void {
    this.#statements.clear();
    this.#db.exec(sql);
  }

  get<TRow>(
    schema: z.core.$ZodType<TRow>,
    sql: string,
    ...parameters: SQLInputValue[]
  ): TRow | undefined {
    const row = this.#statement(sql).get(...parameters);

    return row === undefined ? undefined : z.parse(schema, row);
  }

  all<TRow>(
    schema: z.core.$ZodType<TRow>,
    sql: string,
    ...parameters: SQLInputValue[]
  ): TRow[] {
    return this.#statement(sql)
      .all(...parameters)
      .map((row) => z.parse(schema, row));
  }

  run(
    sql: string,
    ...parameters: SQLInputValue[]
  ): StatementResultingChanges {
    return this.#statement(sql).run(...parameters);
  }

  transaction<TResult>(
    body: () => TResult
  ): TResult {
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      const result = body();
      this.#db.exec("COMMIT");

      return result;
    }
    catch (error) {
      if (this.#db.isTransaction) {
        this.#db.exec("ROLLBACK");
      }

      throw error;
    }
  }

  close(): void {
    this.#statements.clear();
    if (this.isOpen) {
      this.#db.close();
    }
  }

  [Symbol.dispose](): void {
    this.close();
  }

  #statement(
    sql: string
  ): StatementSync {
    let statement = this.#statements.get(sql);
    if (statement === undefined) {
      statement = this.#db.prepare(sql);
      this.#statements.set(sql, statement);
    }

    return statement;
  }
}
