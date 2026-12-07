// Import Internal Dependencies
import {
  ACCOUNTS_CATEGORY,
  type AuditCategory,
  type AuditRow
} from "./api.ts";

// CONSTANTS
export const AUDIT_ROW_CATEGORIES = {
  edits: "edits",
  asset: "structure",
  tag: "structure",
  folder: "structure",
  account: ACCOUNTS_CATEGORY,
  settings: "settings"
} as const satisfies Record<AuditRow["type"], AuditCategory>;

export interface AuditSpan {
  start: number;
  end: number;
}

export type AuditTimed =
  | Pick<Extract<AuditRow, { type: "edits"; }>, "type" | "from" | "to">
  | Pick<Exclude<AuditRow, { type: "edits"; }>, "type" | "at">;

export function auditSpan(
  timed: AuditTimed
): AuditSpan {
  return timed.type === "edits" ?
    { start: timed.from, end: timed.to } :
    { start: timed.at, end: timed.at };
}
