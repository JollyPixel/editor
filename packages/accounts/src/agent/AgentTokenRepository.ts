// Import Internal Dependencies
import type { SecretToken } from "../auth/SecretToken.ts";
import type { SqliteDatabase } from "../store/SqliteDatabase.ts";
import type { AgentToken } from "./AgentToken.ts";

// CONSTANTS
const kColumns = [
  "id",
  "owner_id AS ownerId",
  "name",
  "created_at AS createdAt",
  "(SELECT hash FROM agent_avatars WHERE token_id = agent_tokens.id) AS avatarHash"
].join(", ");

export interface StoredAgentToken extends Omit<AgentToken, "avatar"> {
  avatarHash: string | null;
}

export class AgentTokenRepository {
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
    token: Omit<AgentToken, "avatar">,
    value: SecretToken
  ): void {
    this.#db.run(
      `INSERT INTO agent_tokens (id, realm_id, token_hash, owner_id, name, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      token.id,
      this.#realmId,
      value.digest,
      token.ownerId,
      token.name,
      token.createdAt
    );
  }

  live(
    value: SecretToken
  ): StoredAgentToken | null {
    return this.#db.get<StoredAgentToken>(
      `SELECT ${kColumns} FROM agent_tokens
       WHERE realm_id = ? AND token_hash = ? AND revoked_at IS NULL`,
      this.#realmId,
      value.digest
    ) ?? null;
  }

  byId(
    id: string
  ): StoredAgentToken | null {
    return this.#db.get<StoredAgentToken>(
      `SELECT ${kColumns} FROM agent_tokens WHERE realm_id = ? AND id = ?`,
      this.#realmId,
      id
    ) ?? null;
  }

  ownedBy(
    ownerId: string
  ): StoredAgentToken[] {
    return this.#db.all<StoredAgentToken>(
      `SELECT ${kColumns} FROM agent_tokens
       WHERE realm_id = ? AND owner_id = ? AND revoked_at IS NULL
       ORDER BY created_at, rowid`,
      this.#realmId,
      ownerId
    );
  }

  revoke(
    id: string,
    ownerId: string,
    now: number
  ): StoredAgentToken | null {
    return this.#db.get<StoredAgentToken>(
      `UPDATE agent_tokens SET revoked_at = ?
       WHERE realm_id = ? AND id = ? AND owner_id = ? AND revoked_at IS NULL
       RETURNING ${kColumns}`,
      now,
      this.#realmId,
      id,
      ownerId
    ) ?? null;
  }

  revokeOwnedBy(
    ownerId: string,
    now: number
  ): void {
    this.#db.run(
      `UPDATE agent_tokens SET revoked_at = ?
       WHERE realm_id = ? AND owner_id = ? AND revoked_at IS NULL`,
      now,
      this.#realmId,
      ownerId
    );
  }
}
