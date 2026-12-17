// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import { AccountRepository } from "../account/AccountRepository.ts";
import { PreferenceRepository } from "../account/PreferenceRepository.ts";
import type { IssuedCredentials } from "../auth/IssuedCredentials.ts";
import { AvatarRepository } from "../avatar/AvatarRepository.ts";
import { MembershipRepository } from "../realm/MembershipRepository.ts";
import { SessionRepository } from "../session/SessionRepository.ts";
import { selectIssuedCredentials } from "./issuedCredentials.ts";
import { RealmDatabase } from "./RealmDatabase.ts";
import {
  REALM_TABLES,
  SCHEMA_VERSION,
  SQL_SCHEMA
} from "./schema.ts";
import {
  IN_MEMORY_LOCATION,
  SqliteDatabase
} from "./SqliteDatabase.ts";

// CONSTANTS
export { IN_MEMORY_LOCATION } from "./SqliteDatabase.ts";

const kVersionRowSchema = z.object({
  user_version: z.number()
});

export class AccountsDatabase implements Disposable {
  static async open(
    location: string = IN_MEMORY_LOCATION
  ): Promise<AccountsDatabase> {
    return new AccountsDatabase(
      await SqliteDatabase.open(location)
    );
  }

  readonly accounts: AccountRepository;
  readonly memberships: MembershipRepository;
  readonly sessions: SessionRepository;
  readonly avatars: AvatarRepository;
  readonly agentAvatars: AvatarRepository;
  readonly preferences: PreferenceRepository;

  #db: SqliteDatabase;

  constructor(
    db: SqliteDatabase
  ) {
    const version = db.get(kVersionRowSchema, "PRAGMA user_version")?.user_version ?? 0;
    const written = db.get(
      z.unknown(),
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'"
    ) !== undefined;
    if (written && version !== SCHEMA_VERSION) {
      throw new Error(
        `The accounts database has schema version ${version} and this server ` +
        `reads version ${SCHEMA_VERSION}: delete it to start over.`
      );
    }
    this.#db = db;
    this.#db.exec(SQL_SCHEMA);
    this.accounts = new AccountRepository(db);
    this.memberships = new MembershipRepository(db);
    this.sessions = new SessionRepository(db);
    this.avatars = new AvatarRepository(db, "account");
    this.agentAvatars = new AvatarRepository(db, "agent");
    this.preferences = new PreferenceRepository(db);
  }

  realm(
    realmId: string
  ): RealmDatabase {
    return new RealmDatabase(this.#db, realmId);
  }

  forgetRealm(
    realmId: string
  ): void {
    this.#db.transaction(() => {
      for (const table of REALM_TABLES) {
        this.#db.run(`DELETE FROM ${table} WHERE realm_id = ?`, realmId);
      }
    });
  }

  issuedBy(
    accountId: string
  ): IssuedCredentials {
    return selectIssuedCredentials(this.#db, accountId, null);
  }

  transaction<TResult>(
    body: () => TResult
  ): TResult {
    return this.#db.transaction(body);
  }

  close(): void {
    this.#db.close();
  }

  [Symbol.dispose](): void {
    this.close();
  }
}
