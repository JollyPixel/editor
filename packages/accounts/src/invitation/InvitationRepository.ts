// Import Third-party Dependencies
import type { SqliteDatabase } from "@jolly-pixel/sqlite";

// Import Internal Dependencies
import type { SecretToken } from "../auth/SecretToken.ts";
import {
  invitationSchema,
  type Invitation
} from "./Invitation.ts";

// CONSTANTS
const kColumns = [
  "id",
  "role",
  "email",
  "created_by AS createdBy",
  "created_at AS createdAt",
  "expires_at AS expiresAt"
].join(", ");

export class InvitationRepository {
  #db: SqliteDatabase;
  #realmId: string;

  constructor(
    db: SqliteDatabase,
    realmId: string
  ) {
    this.#db = db;
    this.#realmId = realmId;
  }

  insert(
    invitation: Invitation,
    token: SecretToken
  ): void {
    this.#db.run(
      `INSERT INTO invitations (id, realm_id, token_hash, role, email, created_by, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      invitation.id,
      this.#realmId,
      token.digest,
      invitation.role,
      invitation.email,
      invitation.createdBy,
      invitation.createdAt,
      invitation.expiresAt
    );
  }

  byToken(
    token: SecretToken,
    now: number
  ): Invitation | null {
    return this.#db.get(
      invitationSchema,
      `SELECT ${kColumns} FROM invitations
       WHERE realm_id = ? AND token_hash = ? AND expires_at > ?`,
      this.#realmId,
      token.digest,
      now
    ) ?? null;
  }

  byId(
    id: string,
    now: number
  ): Invitation | null {
    return this.#db.get(
      invitationSchema,
      `SELECT ${kColumns} FROM invitations
       WHERE realm_id = ? AND id = ? AND expires_at > ?`,
      this.#realmId,
      id,
      now
    ) ?? null;
  }

  live(
    now: number
  ): Invitation[] {
    return this.#db.all(
      invitationSchema,
      `SELECT ${kColumns} FROM invitations WHERE realm_id = ? AND expires_at > ?
       ORDER BY created_at, rowid`,
      this.#realmId,
      now
    );
  }

  delete(
    id: string
  ): void {
    this.#db.run(
      "DELETE FROM invitations WHERE realm_id = ? AND id = ?",
      this.#realmId,
      id
    );
  }

  deleteExpired(
    now: number
  ): void {
    this.#db.run(
      "DELETE FROM invitations WHERE realm_id = ? AND expires_at <= ?",
      this.#realmId,
      now
    );
  }
}
