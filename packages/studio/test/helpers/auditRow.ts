// Import Third-party Dependencies
import type { AuditRow } from "@jolly-pixel/server";

type OmitEach<TRow, TKey extends PropertyKey> = TRow extends unknown ?
  Omit<TRow, TKey> :
  never;

export function auditRow(
  fields: OmitEach<AuditRow, "id" | "actor">
): AuditRow {
  return {
    id: 1,
    actor: {
      key: "user:alice-id",
      id: "alice-id",
      name: "Alice",
      kind: "user"
    },
    ...fields
  };
}
