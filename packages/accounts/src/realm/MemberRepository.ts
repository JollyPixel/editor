// Import Internal Dependencies
import {
  ACCOUNT_COLUMNS,
  ACCOUNT_TABLES,
  toAccountEntity,
  type AccountRow
} from "../account/AccountRepository.ts";
import type { Username } from "../account/Username.ts";
import type { SqliteDatabase } from "../store/SqliteDatabase.ts";
import { Enrollment } from "./Enrollment.ts";
import {
  Membership,
  type MembershipStatus
} from "./Membership.ts";

// CONSTANTS
const kEnrollments = `SELECT ${ACCOUNT_COLUMNS}, memberships.role, memberships.status
  FROM ${ACCOUNT_TABLES}
  LEFT JOIN memberships
  ON memberships.user_id = users.id AND memberships.realm_id = ?`;

interface EnrollmentRow extends AccountRow {
  role: string | null;
  status: MembershipStatus | null;
}

interface AccountIdRow {
  accountId: string;
}

interface CountRow {
  count: number;
}

export class MemberRepository {
  #db: SqliteDatabase;
  #realmId: string;

  constructor(
    db: SqliteDatabase,
    realmId: string
  ) {
    this.#db = db;
    this.#realmId = realmId;
  }

  byId(
    accountId: string
  ): Enrollment | null {
    return this.#one(`${kEnrollments} WHERE users.id = ?`, accountId);
  }

  named(
    username: Username
  ): Enrollment | null {
    return this.#one(`${kEnrollments} WHERE users.username_key = ?`, username.key);
  }

  admitted(): Enrollment[] {
    return this.#all(
      `${kEnrollments}
       WHERE ownership.user_id IS NOT NULL OR memberships.status = 'active'
       ORDER BY users.created_at, users.rowid`
    );
  }

  requests(): Enrollment[] {
    return this.#all(
      `${kEnrollments} WHERE memberships.status = 'pending'
       ORDER BY memberships.created_at, memberships.rowid`
    );
  }

  pendingSize(): number {
    return this.#db.get<CountRow>(
      `SELECT COUNT(*) AS count FROM memberships
       WHERE realm_id = ? AND status = 'pending'`,
      this.#realmId
    )?.count ?? 0;
  }

  holders(
    role: string
  ): string[] {
    return this.#db.all<AccountIdRow>(
      `SELECT user_id AS accountId FROM memberships
       WHERE realm_id = ? AND role = ? ORDER BY created_at, rowid`,
      this.#realmId,
      role
    ).map((row) => row.accountId);
  }

  renameRole(
    from: string,
    to: string
  ): string[] {
    return this.#db.all<AccountIdRow>(
      `UPDATE memberships SET role = ? WHERE realm_id = ? AND role = ?
       RETURNING user_id AS accountId`,
      to,
      this.#realmId,
      from
    ).map((row) => row.accountId);
  }

  save(
    membership: Membership
  ): void {
    this.#db.run(
      `INSERT INTO memberships (realm_id, user_id, role, status, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (realm_id, user_id)
       DO UPDATE SET role = excluded.role, status = excluded.status`,
      this.#realmId,
      membership.accountId,
      membership.role,
      membership.status,
      Date.now()
    );
  }

  delete(
    accountId: string
  ): void {
    this.#db.run(
      "DELETE FROM memberships WHERE realm_id = ? AND user_id = ?",
      this.#realmId,
      accountId
    );
  }

  #one(
    sql: string,
    key: string
  ): Enrollment | null {
    const row = this.#db.get<EnrollmentRow>(sql, this.#realmId, key);

    return row === undefined ? null : this.#toEnrollment(row);
  }

  #all(
    sql: string
  ): Enrollment[] {
    return this.#db
      .all<EnrollmentRow>(sql, this.#realmId)
      .map((row) => this.#toEnrollment(row));
  }

  #toEnrollment(
    row: EnrollmentRow
  ): Enrollment {
    return new Enrollment(
      toAccountEntity(row),
      row.role === null || row.status === null ?
        null :
        new Membership({
          realmId: this.#realmId,
          accountId: row.id,
          role: row.role,
          status: row.status
        })
    );
  }
}
