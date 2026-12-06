// Import Internal Dependencies
import type { SqliteDatabase } from "../store/SqliteDatabase.ts";
import {
  Membership,
  type MembershipFields
} from "./Membership.ts";

interface RealmRow {
  realmId: string;
}

export class MembershipRepository {
  #db: SqliteDatabase;

  constructor(
    db: SqliteDatabase
  ) {
    this.#db = db;
  }

  ofAccount(
    accountId: string
  ): Membership[] {
    return this.#db.all<MembershipFields>(
      `SELECT realm_id AS realmId, user_id AS accountId, role, status
       FROM memberships WHERE user_id = ? ORDER BY created_at, rowid`,
      accountId
    ).map((fields) => new Membership(fields));
  }

  realmIds(): string[] {
    return this.#db.all<RealmRow>(
      "SELECT DISTINCT realm_id AS realmId FROM memberships"
    ).map((row) => row.realmId);
  }
}
