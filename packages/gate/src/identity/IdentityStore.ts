// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import type {
  ExternalIdentity,
  LinkedAccount
} from "./ExternalIdentity.ts";

// CONSTANTS
export const IN_MEMORY_LOCATION = ":memory:";
const kSchemaVersion = 1;
const kOwnerOnlyDirectoryMode = 0o700;
const kOwnerOnlyFileMode = 0o600;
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
const kAccountRowsSchema = z.array(kAccountRowSchema);
const kVersionRowSchema = z.object({
  user_version: z.number()
});

export class IdentityStore implements Disposable {
  static async open(
    location: string = IN_MEMORY_LOCATION
  ): Promise<IdentityStore> {
    const { DatabaseSync } = await import("node:sqlite");
    if (location !== IN_MEMORY_LOCATION) {
      await fs.mkdir(path.dirname(location), {
        recursive: true,
        mode: kOwnerOnlyDirectoryMode
      });
      await using file = await fs.open(location, "a", kOwnerOnlyFileMode);
      await file.chmod(kOwnerOnlyFileMode);
    }

    return new IdentityStore(new DatabaseSync(location));
  }

  #db: DatabaseSync;

  constructor(
    db: DatabaseSync
  ) {
    this.#db = db;
    this.#db.exec("PRAGMA foreign_keys = ON;");
    const { user_version: version } = kVersionRowSchema.parse(
      this.#db.prepare("PRAGMA user_version").get()
    );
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
    const row = this.#db
      .prepare("SELECT account_id, username FROM identities WHERE provider = ? AND subject = ?")
      .get(identity.provider, identity.subject);

    return row === undefined ? null : kAccountRowSchema.parse(row);
  }

  findByEmail(
    emails: Iterable<string>
  ): LinkedAccount | null {
    const statement = this.#db.prepare(`
      SELECT DISTINCT identities.account_id, identities.username
      FROM identity_emails
      JOIN identities USING (provider, subject)
      WHERE identity_emails.email = ?
    `);
    const accounts = new Map<string, LinkedAccount>();
    for (const email of new Set(emails)) {
      for (const account of kAccountRowsSchema.parse(statement.all(email))) {
        accounts.set(account.id, account);
      }
    }

    return accounts.size === 1 ? [...accounts.values()][0] : null;
  }

  link(
    identity: ExternalIdentity,
    account: LinkedAccount
  ): void {
    this.#transaction(() => {
      this.#db.prepare(`
        INSERT INTO identities (provider, subject, account_id, username, linked_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (provider, subject)
        DO UPDATE SET account_id = excluded.account_id, username = excluded.username
      `).run(identity.provider, identity.subject, account.id, account.username, Date.now());
      this.#db
        .prepare("DELETE FROM identity_emails WHERE provider = ? AND subject = ?")
        .run(identity.provider, identity.subject);
      const insert = this.#db.prepare(
        "INSERT OR IGNORE INTO identity_emails (provider, subject, email) VALUES (?, ?, ?)"
      );
      for (const email of identity.verifiedEmails) {
        insert.run(identity.provider, identity.subject, email);
      }
    });
  }

  forget(
    accountId: string
  ): void {
    this.#db.prepare("DELETE FROM identities WHERE account_id = ?").run(accountId);
  }

  close(): void {
    if (this.#db.isOpen) {
      this.#db.close();
    }
  }

  [Symbol.dispose](): void {
    this.close();
  }

  #transaction(
    body: () => void
  ): void {
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      body();
      this.#db.exec("COMMIT");
    }
    catch (error) {
      this.#db.exec("ROLLBACK");

      throw error;
    }
  }
}
