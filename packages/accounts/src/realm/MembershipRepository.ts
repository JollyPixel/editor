// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import type { SqliteDatabase } from "../store/SqliteDatabase.ts";
import { Membership } from "./Membership.ts";

// CONSTANTS
const kMembershipRowSchema = z.object({
  realmId: z.string(),
  accountId: z.string(),
  role: z.string(),
  status: z.enum(["active", "pending"])
});
const kRealmRowSchema = z.object({
  realmId: z.string()
});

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
    return this.#db.all(
      kMembershipRowSchema,
      `SELECT realm_id AS realmId, user_id AS accountId, role, status
       FROM memberships WHERE user_id = ? ORDER BY created_at, rowid`,
      accountId
    ).map((fields) => new Membership(fields));
  }

  realmIds(): string[] {
    return this.#db.all(
      kRealmRowSchema,
      "SELECT DISTINCT realm_id AS realmId FROM memberships"
    ).map((row) => row.realmId);
  }
}
