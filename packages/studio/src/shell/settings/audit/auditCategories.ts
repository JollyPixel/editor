// Import Third-party Dependencies
import { css } from "lit";
import type {
  IconName,
  IconTone
} from "@jolly-pixel/ui";
import {
  ACCOUNTS_CATEGORY,
  type AuditCategory
} from "@jolly-pixel/server";

export interface AuditCategoryLook {
  label: string;
  icon: IconName;
  tone: IconTone;
}

export const AUDIT_CATEGORY_LOOKS: Readonly<Record<AuditCategory, AuditCategoryLook>> = {
  edits: {
    label: "Edits",
    icon: "pencil",
    tone: "sky"
  },
  structure: {
    label: "Structure",
    icon: "folder",
    tone: "amber"
  },
  [ACCOUNTS_CATEGORY]: {
    label: "Accounts",
    icon: "users",
    tone: "violet"
  },
  settings: {
    label: "Settings",
    icon: "settings",
    tone: "teal"
  }
};

export const auditCategoryStyles = css`
  :host {
    --jolly-icon-tone-rest: 100%;
    --jolly-icon-ink-strength: 100%;
  }
`;

export function auditToneStyle(
  category: AuditCategory
): string {
  return `--studio-audit-tone: var(--jolly-tone-${AUDIT_CATEGORY_LOOKS[category].tone})`;
}
