// Import Third-party Dependencies
import type { PasswordHash } from "@jolly-pixel/network/node";
import * as z from "zod";

// Import Internal Dependencies
import type { SqliteDatabase } from "../store/SqliteDatabase.ts";
import { AccountEntity } from "./AccountEntity.ts";
import type { Username } from "./Username.ts";

// CONSTANTS
export const ACCOUNT_COLUMNS = [
  "users.id",
  "users.username",
  "avatars.hash AS avatarHash",
  "ownership.user_id IS NOT NULL AS owner"
].join(", ");
export const ACCOUNT_TABLES = [
  "users",
  "LEFT JOIN avatars ON avatars.user_id = users.id",
  "LEFT JOIN ownership ON ownership.user_id = users.id"
].join(" ");
const kNoPassword = new Uint8Array(0);
export const ACCOUNT_ROW_SCHEMA = z.object({
  id: z.string(),
  username: z.string(),
  avatarHash: z.nullable(z.string()),
  owner: z.number()
});
const kCredentialsRowSchema = ACCOUNT_ROW_SCHEMA.extend({
  digest: z.instanceof(Uint8Array),
  salt: z.instanceof(Uint8Array)
});
const kCountRowSchema = z.object({
  count: z.number()
});
const kPasswordRowSchema = z.object({
  hasPassword: z.number()
});

export interface AccountCredentials {
  account: AccountEntity;
  hash: PasswordHash | null;
}

export type AccountRow = z.infer<typeof ACCOUNT_ROW_SCHEMA>;

export class AccountRepository implements Iterable<AccountEntity> {
  #db: SqliteDatabase;

  constructor(
    db: SqliteDatabase
  ) {
    this.#db = db;
  }

  get size(): number {
    return this.#db.get(
      kCountRowSchema,
      "SELECT COUNT(*) AS count FROM users"
    )?.count ?? 0;
  }

  byId(
    id: string
  ): AccountEntity | null {
    const row = this.#db.get(
      ACCOUNT_ROW_SCHEMA,
      `SELECT ${ACCOUNT_COLUMNS} FROM ${ACCOUNT_TABLES} WHERE users.id = ?`,
      id
    );

    return row === undefined ? null : toAccountEntity(row);
  }

  owner(): AccountEntity | null {
    const row = this.#db.get(
      ACCOUNT_ROW_SCHEMA,
      `SELECT ${ACCOUNT_COLUMNS} FROM ${ACCOUNT_TABLES}
       WHERE ownership.user_id IS NOT NULL`
    );

    return row === undefined ? null : toAccountEntity(row);
  }

  named(
    username: Username
  ): AccountEntity | null {
    return this.credentials(username)?.account ?? null;
  }

  credentials(
    username: Username
  ): AccountCredentials | null {
    const row = this.#db.get(
      kCredentialsRowSchema,
      `SELECT ${ACCOUNT_COLUMNS}, users.digest, users.salt
       FROM ${ACCOUNT_TABLES} WHERE users.username_key = ?`,
      username.key
    );
    if (row === undefined) {
      return null;
    }

    return {
      account: toAccountEntity(row),
      hash: row.digest.byteLength === 0 ?
        null :
        {
          digest: Buffer.from(row.digest),
          salt: Buffer.from(row.salt)
        }
    };
  }

  hasPassword(
    id: string
  ): boolean {
    return this.#db.get(
      kPasswordRowSchema,
      "SELECT length(digest) > 0 AS hasPassword FROM users WHERE id = ?",
      id
    )?.hasPassword === 1;
  }

  insert(
    account: AccountEntity,
    username: Username,
    hash: PasswordHash | null
  ): void {
    this.#db.run(
      `INSERT INTO users (id, username, username_key, digest, salt, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      account.id,
      account.username,
      username.key,
      hash?.digest ?? kNoPassword,
      hash?.salt ?? kNoPassword,
      Date.now()
    );
    if (account.owner) {
      this.assignOwner(account.id);
    }
  }

  assignOwner(
    id: string
  ): void {
    this.#db.run(
      `INSERT INTO ownership (singleton, user_id) VALUES (1, ?)
       ON CONFLICT (singleton) DO UPDATE SET user_id = excluded.user_id`,
      id
    );
  }

  delete(
    id: string
  ): void {
    this.#db.run("DELETE FROM users WHERE id = ?", id);
  }

  * [Symbol.iterator](): IterableIterator<AccountEntity> {
    const rows = this.#db.all(
      ACCOUNT_ROW_SCHEMA,
      `SELECT ${ACCOUNT_COLUMNS} FROM ${ACCOUNT_TABLES} ORDER BY users.created_at, users.rowid`
    );
    for (const row of rows) {
      yield toAccountEntity(row);
    }
  }
}

export function toAccountEntity(
  row: AccountRow
): AccountEntity {
  return new AccountEntity({
    id: row.id,
    username: row.username,
    avatarHash: row.avatarHash,
    owner: row.owner === 1
  });
}
