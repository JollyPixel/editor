// Import Internal Dependencies
import type { Invitation } from "../invitation/Invitation.ts";
import type { SessionToken } from "../session/SessionToken.ts";
import type { SqliteDatabase } from "./SqliteDatabase.ts";

// CONSTANTS
const kColumns = "id, role, email, created_by, created_at, expires_at";

interface InvitationRow {
  id: string;
  role: string;
  email: string | null;
  created_by: string;
  created_at: number;
  expires_at: number;
}

export class InvitationRepository {
  #db: SqliteDatabase;

  constructor(
    db: SqliteDatabase
  ) {
    this.#db = db;
  }

  insert(
    realmId: string,
    invitation: Invitation,
    token: SessionToken
  ): void {
    this.#db.run(
      `INSERT INTO invitations (id, realm_id, token_hash, role, email, created_by, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      invitation.id,
      realmId,
      token.digest,
      invitation.role,
      invitation.email,
      invitation.createdBy,
      invitation.createdAt,
      invitation.expiresAt
    );
  }

  byToken(
    realmId: string,
    token: SessionToken,
    now: number
  ): Invitation | null {
    const row = this.#db.get<InvitationRow>(
      `SELECT ${kColumns} FROM invitations
       WHERE realm_id = ? AND token_hash = ? AND expires_at > ?`,
      realmId,
      token.digest,
      now
    );

    return row === undefined ? null : toInvitation(row);
  }

  byId(
    realmId: string,
    id: string,
    now: number
  ): Invitation | null {
    const row = this.#db.get<InvitationRow>(
      `SELECT ${kColumns} FROM invitations
       WHERE realm_id = ? AND id = ? AND expires_at > ?`,
      realmId,
      id,
      now
    );

    return row === undefined ? null : toInvitation(row);
  }

  live(
    realmId: string,
    now: number
  ): Invitation[] {
    return this.#db.all<InvitationRow>(
      `SELECT ${kColumns} FROM invitations WHERE realm_id = ? AND expires_at > ?
       ORDER BY created_at, rowid`,
      realmId,
      now
    ).map(toInvitation);
  }

  delete(
    id: string
  ): void {
    this.#db.run("DELETE FROM invitations WHERE id = ?", id);
  }

  deleteExpired(
    realmId: string,
    now: number
  ): void {
    this.#db.run(
      "DELETE FROM invitations WHERE realm_id = ? AND expires_at <= ?",
      realmId,
      now
    );
  }
}

function toInvitation(
  row: InvitationRow
): Invitation {
  return {
    id: row.id,
    role: row.role,
    email: row.email,
    createdBy: row.created_by,
    createdAt: row.created_at,
    expiresAt: row.expires_at
  };
}
