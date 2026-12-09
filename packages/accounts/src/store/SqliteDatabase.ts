// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import type {
  DatabaseSync,
  SQLInputValue,
  SQLOutputValue,
  StatementResultingChanges,
  StatementSync
} from "node:sqlite";

// CONSTANTS
export const IN_MEMORY_LOCATION = ":memory:";
const kOwnerOnlyDirectoryMode = 0o700;
const kOwnerOnlyFileMode = 0o600;

export class SqliteDatabase implements Disposable {
  static async open(
    location: string = IN_MEMORY_LOCATION
  ): Promise<SqliteDatabase> {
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

    const db = new DatabaseSync(location);
    if (location !== IN_MEMORY_LOCATION) {
      db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
    }

    return new SqliteDatabase(db);
  }

  #db: DatabaseSync;
  #statements = new Map<string, StatementSync>();

  constructor(
    db: DatabaseSync
  ) {
    this.#db = db;
    this.#db.exec("PRAGMA foreign_keys = ON;");
  }

  exec(
    sql: string
  ): void {
    this.#statements.clear();
    this.#db.exec(sql);
  }

  get<TRow>(
    sql: string,
    ...parameters: SQLInputValue[]
  ): TRow | undefined {
    const row = this.#statement(sql).get(...parameters);

    return row === undefined ? undefined : toPlainRow<TRow>(row);
  }

  all<TRow>(
    sql: string,
    ...parameters: SQLInputValue[]
  ): TRow[] {
    return this.#statement(sql)
      .all(...parameters)
      .map((row) => toPlainRow<TRow>(row));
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
      this.#db.exec("ROLLBACK");

      throw error;
    }
  }

  close(): void {
    this.#statements.clear();
    if (this.#db.isOpen) {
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

function toPlainRow<TRow>(
  row: Record<string, SQLOutputValue>
): TRow {
  return { ...row } as TRow;
}
