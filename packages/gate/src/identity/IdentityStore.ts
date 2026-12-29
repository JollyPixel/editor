// Import Third-party Dependencies
import { SqliteDatabase } from "@jolly-pixel/sqlite";
import * as z from "zod";

// Import Internal Dependencies
import type {
  ExternalIdentity,
  LinkedAccount
} from "./ExternalIdentity.ts";

// CONSTANTS
const kSchemaVersion = 1;
const kSchema = `
CREATE TABLE IF NOT EXISTS identities (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  account_id TEXT NOT NULL,
  username TEXT NOT NULL,
  linked_at INTEGER NOT NULL,
  PRIMARY KEY (provider, subject)
) STRICT;
CREATE INDEX IF NOT EXISTS identities_account ON identities (account_id);
CREATE TABLE IF NOT EXISTS identity_emails (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  email TEXT NOT NULL,
  PRIMARY KEY (provider, subject, email),
  FOREIGN KEY (provider, subject)
    REFERENCES identities (provider, subject) ON DELETE CASCADE
) STRICT;
CREATE INDEX IF NOT EXISTS identity_emails_email ON identity_emails (email);
`;

const kAccountRowSchema = z.object({
  account_id: z.string(),
  username: z.string()
}).transform((row): LinkedAccount => {
  return {
    id: row.account_id,
    username: row.username
  };
});

export class IdentityStore implements Disposable {
  static async open(
    location?: string
  ): Promise<IdentityStore> {
    return SqliteDatabase.open(
      location,
      (db) => new IdentityStore(db)
    );
  }

  #db: SqliteDatabase;

  constructor(
    db: SqliteDatabase
  ) {
    this.#db = db;
    const version = db.userVersion;
    if (version !== 0 && version !== kSchemaVersion) {
      throw new Error(
        `the identity database has schema version ${version}, expected ${kSchemaVersion}`
      );
    }
    this.#db.exec(kSchema);
    this.#db.exec(`PRAGMA user_version = ${kSchemaVersion};`);
  }

  find(
    identity: Pick<ExternalIdentity, "provider" | "subject">
  ): LinkedAccount | null {
    return this.#db.get(
      kAccountRowSchema,
      "SELECT account_id, username FROM identities WHERE provider = ? AND subject = ?",
      identity.provider,
      identity.subject
    ) ?? null;
  }

  findByEmail(
    emails: Iterable<string>
  ): LinkedAccount | null {
    const accounts = new Map<string, LinkedAccount>();
    for (const email of new Set(emails)) {
      const linked = this.#db.all(
        kAccountRowSchema,
        `SELECT DISTINCT identities.account_id, identities.username
        FROM identity_emails
        JOIN identities USING (provider, subject)
        WHERE identity_emails.email = ?`,
        email
      );
      for (const account of linked) {
        accounts.set(account.id, account);
      }
    }

    return accounts.size === 1 ? [...accounts.values()][0] : null;
  }

  link(
    identity: ExternalIdentity,
    account: LinkedAccount
  ): void {
    this.#db.transaction(() => {
      this.#db.run(
        `INSERT INTO identities (provider, subject, account_id, username, linked_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (provider, subject)
        DO UPDATE SET account_id = excluded.account_id, username = excluded.username`,
        identity.provider,
        identity.subject,
        account.id,
        account.username,
        Date.now()
      );
      this.#db.run(
        "DELETE FROM identity_emails WHERE provider = ? AND subject = ?",
        identity.provider,
        identity.subject
      );
      for (const email of identity.verifiedEmails) {
        this.#db.run(
          "INSERT OR IGNORE INTO identity_emails (provider, subject, email) VALUES (?, ?, ?)",
          identity.provider,
          identity.subject,
          email
        );
      }
    });
  }

  forget(
    accountId: string
  ): void {
    this.#db.run("DELETE FROM identities WHERE account_id = ?", accountId);
  }

  close(): void {
    this.#db.close();
  }

  [Symbol.dispose](): void {
    this.close();
  }
}
