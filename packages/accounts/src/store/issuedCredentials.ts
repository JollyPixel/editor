// Import Internal Dependencies
import type { IssuedCredentials } from "../auth/IssuedCredentials.ts";
import type { SqliteDatabase } from "./SqliteDatabase.ts";

interface IdRow {
  id: string;
}

export function selectIssuedCredentials(
  db: SqliteDatabase,
  accountId: string,
  realmId: string | null
): IssuedCredentials {
  const inRealm = realmId === null ? "" : "AND realm_id = ?";
  const realm = realmId === null ? [] : [realmId];

  return {
    shareLinkIds: db.all<IdRow>(
      `SELECT id FROM share_links WHERE created_by = ? ${inRealm}
       ORDER BY created_at, rowid`,
      accountId,
      ...realm
    ).map((row) => row.id),
    agentTokenIds: db.all<IdRow>(
      `SELECT id FROM agent_tokens
       WHERE owner_id = ? AND revoked_at IS NULL ${inRealm}
       ORDER BY created_at, rowid`,
      accountId,
      ...realm
    ).map((row) => row.id)
  };
}
