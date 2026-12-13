// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import type { SecretToken } from "../auth/SecretToken.ts";
import type { SqliteDatabase } from "../store/SqliteDatabase.ts";

// CONSTANTS
const kSessionRowSchema = z.object({
  user_id: z.string()
});

export class SessionRepository {
  #db: SqliteDatabase;

  constructor(
    db: SqliteDatabase
  ) {
    this.#db = db;
  }

  open(
    token: SecretToken,
    accountId: string,
    expiresAt: number
  ): void {
    this.#db.run(
      "DELETE FROM sessions WHERE expires_at <= ?",
      Date.now()
    );
    this.#db.run(
      "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
      token.digest,
      accountId,
      expiresAt
    );
  }

  owner(
    token: SecretToken
  ): string | null {
    const row = this.#db.get(
      kSessionRowSchema,
      "SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?",
      token.digest,
      Date.now()
    );

    return row?.user_id ?? null;
  }

  close(
    token: SecretToken
  ): string | null {
    const row = this.#db.get(
      kSessionRowSchema,
      "DELETE FROM sessions WHERE token_hash = ? RETURNING user_id",
      token.digest
    );

    return row?.user_id ?? null;
  }
}
