// Import Internal Dependencies
import type { SqliteDatabase } from "../store/SqliteDatabase.ts";
import type { ShareLink } from "./ShareLink.ts";

// CONSTANTS
const kColumns = [
  "id",
  "token",
  "asset_id AS assetId",
  "created_by AS createdBy",
  "created_at AS createdAt",
  "expires_at AS expiresAt"
].join(", ");
const kLive = "(expires_at IS NULL OR expires_at > ?)";

interface NextExpiryRow {
  expiresAt: number | null;
}

export class ShareLinkRepository {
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
    link: ShareLink
  ): void {
    this.#db.run(
      `INSERT INTO share_links (id, realm_id, token, asset_id, created_by, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      link.id,
      this.#realmId,
      link.token,
      link.assetId,
      link.createdBy,
      link.createdAt,
      link.expiresAt
    );
  }

  byToken(
    token: string,
    now: number
  ): ShareLink | null {
    return this.#db.get<ShareLink>(
      `SELECT ${kColumns} FROM share_links
       WHERE realm_id = ? AND token = ? AND ${kLive}`,
      this.#realmId,
      token,
      now
    ) ?? null;
  }

  byId(
    id: string,
    now: number
  ): ShareLink | null {
    return this.#db.get<ShareLink>(
      `SELECT ${kColumns} FROM share_links
       WHERE realm_id = ? AND id = ? AND ${kLive}`,
      this.#realmId,
      id,
      now
    ) ?? null;
  }

  live(
    now: number
  ): ShareLink[] {
    return this.#db.all<ShareLink>(
      `SELECT ${kColumns} FROM share_links WHERE realm_id = ? AND ${kLive}
       ORDER BY created_at, rowid`,
      this.#realmId,
      now
    );
  }

  nextExpiry(): number | null {
    return this.#db.get<NextExpiryRow>(
      "SELECT MIN(expires_at) AS expiresAt FROM share_links WHERE realm_id = ?",
      this.#realmId
    )?.expiresAt ?? null;
  }

  delete(
    id: string
  ): void {
    this.#db.run(
      "DELETE FROM share_links WHERE realm_id = ? AND id = ?",
      this.#realmId,
      id
    );
  }

  deleteCreatedBy(
    accountId: string
  ): void {
    this.#db.run(
      "DELETE FROM share_links WHERE realm_id = ? AND created_by = ?",
      this.#realmId,
      accountId
    );
  }

  deleteExpired(
    now: number
  ): ShareLink[] {
    return this.#db.all<ShareLink>(
      `DELETE FROM share_links WHERE realm_id = ? AND expires_at <= ?
       RETURNING ${kColumns}`,
      this.#realmId,
      now
    );
  }
}
