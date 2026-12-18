// Import Third-party Dependencies
import type {
  AuditAccountActivity,
  AuditAsset,
  AuditRow,
  AuditSettingsSection
} from "@jolly-pixel/server";

export interface AuditFact {
  label: string;
  value: string;
}

// CONSTANTS
const kSectionNames: Readonly<Record<AuditSettingsSection, string>> = {
  kinds: "editor settings",
  access: "access settings",
  kindFilter: "kind filter",
  game: "default scene",
  physics: "physics settings",
  layers: "layer names",
  loop: "game loop settings",
  voxels: "voxel map settings",
  snapshot: "snapshot settings",
  audit: "audit retention",
  links: "project links",
  packages: "editors"
};

export class AuditRowText {
  readonly actor: string;
  readonly action: string;
  readonly detail: string | null;
  readonly facts: readonly AuditFact[];

  constructor(
    row: AuditRow
  ) {
    this.actor = row.actor.name;
    this.action = action(row);
    this.detail = detail(row);
    this.facts = facts(row).filter((fact) => fact !== null);
  }
}

function action(
  row: AuditRow
): string {
  switch (row.type) {
    case "edits":
      return `edited ${assetLabel(row.asset)}`;
    case "asset":
      return row.action === "renamed" && row.previousPath !== undefined ?
        `renamed ${row.previousPath} to ${assetLabel(row.asset)}` :
        `${row.action} ${assetLabel(row.asset)}`;
    case "tag":
      return row.action === "created" ?
        `tagged ${assetLabel(row.asset)} "${row.name}"` :
        `removed the tag "${row.name}" from ${assetLabel(row.asset)}`;
    case "folder":
      return row.action === "moved" && row.previousPath !== undefined ?
        `moved the folder ${row.previousPath} to ${row.path}` :
        `${row.action} the folder ${row.path}`;
    case "settings":
      return `changed the ${kSectionNames[row.section]}`;
    case "account":
      return accountAction(row.activity);
    default:
      return row satisfies never;
  }
}

function detail(
  row: AuditRow
): string | null {
  switch (row.type) {
    case "edits": {
      const changes = editChanges(row);

      return row.summary === null ? changes : `${changes}: ${row.summary}`;
    }
    case "asset":
      return row.tag === undefined ? null : `from the tag "${row.tag}"`;
    case "tag":
      return row.message ?? null;
    default:
      return null;
  }
}

function facts(
  row: AuditRow
): (AuditFact | null)[] {
  switch (row.type) {
    case "edits":
      return [
        fact("Asset", assetLabel(row.asset)),
        fact("Changes", editChanges(row)),
        fact("Summary", row.summary),
        fact("Versions", row.versions === null ? "No longer kept" : "Kept")
      ];
    case "asset":
      return [
        fact("Asset", assetLabel(row.asset)),
        fact("Previous path", row.previousPath),
        fact("Restored from", row.tag)
      ];
    case "tag":
      return [
        fact("Asset", assetLabel(row.asset)),
        fact("Tag", row.name),
        fact("Message", row.message)
      ];
    case "folder":
      return [
        fact("Folder", row.path),
        fact("Previous path", row.previousPath)
      ];
    case "settings":
      return [
        fact("Section", sectionTitle(row.section))
      ];
    case "account":
      return accountFacts(row.activity);
    default:
      return row satisfies never;
  }
}

function accountFacts(
  activity: AuditAccountActivity
): (AuditFact | null)[] {
  switch (activity.type) {
    case "registered":
    case "joined":
      return [
        fact("Person", activity.username),
        fact("Status", activity.pending ? "Waiting for approval" : null)
      ];
    case "approved":
    case "invited":
      return [
        fact("Person", activity.username),
        fact("Role", activity.role)
      ];
    case "role-changed":
      return [
        fact("Person", activity.username),
        fact("Role", `${activity.from} → ${activity.to}`)
      ];
    case "denied":
    case "owner-transferred":
    case "removed":
    case "deleted":
      return [
        fact("Person", activity.username)
      ];
    case "share-link-created":
    case "share-link-revoked":
      return [
        fact("Asset", assetLabel(activity.asset))
      ];
    case "agent-token-created":
    case "agent-token-revoked":
      return [
        fact("Token", activity.name)
      ];
    case "invitation-created":
    case "invitation-revoked":
      return [
        fact("Role", activity.role)
      ];
    default:
      return activity satisfies never;
  }
}

function fact(
  label: string,
  value: string | null | undefined
): AuditFact | null {
  return value === null || value === undefined ?
    null :
    {
      label,
      value
    };
}

function editChanges(
  row: Extract<AuditRow, { type: "edits"; }>
): string {
  const count = `${row.count} ${row.count === 1 ? "change" : "changes"}`;

  return `${count} over ${duration(row.to - row.from)}`;
}

function sectionTitle(
  section: AuditSettingsSection
): string {
  const name = kSectionNames[section];

  return name.charAt(0).toUpperCase() + name.slice(1);
}

function accountAction(
  activity: AuditAccountActivity
): string {
  switch (activity.type) {
    case "registered":
      return activity.pending ? "requested access" : "registered";
    case "joined":
      return activity.pending ? "asked to join" : "joined";
    case "approved":
      return `approved ${activity.username} as ${activity.role}`;
    case "invited":
      return `added ${activity.username} as ${activity.role}`;
    case "denied":
      return `denied ${activity.username}`;
    case "role-changed":
      return `changed the role of ${activity.username}: ${activity.from} → ${activity.to}`;
    case "owner-transferred":
      return `made ${activity.username} the owner`;
    case "removed":
      return `removed ${activity.username}`;
    case "deleted":
      return `deleted the account of ${activity.username}`;
    case "share-link-created":
      return `created a share link to ${assetLabel(activity.asset)}`;
    case "share-link-revoked":
      return `revoked a share link to ${assetLabel(activity.asset)}`;
    case "agent-token-created":
      return `created the agent token "${activity.name}"`;
    case "agent-token-revoked":
      return `revoked the agent token "${activity.name}"`;
    case "invitation-created":
      return `created an invitation link with the role ${activity.role}`;
    case "invitation-revoked":
      return `revoked an invitation link with the role ${activity.role}`;
    default:
      return activity satisfies never;
  }
}

function assetLabel(
  asset: AuditAsset
): string {
  return asset.path ?? asset.id;
}

function duration(
  milliseconds: number
): string {
  const minutes = Math.round(milliseconds / 60_000);
  if (minutes < 1) {
    return "less than a minute";
  }
  if (minutes < 60) {
    return `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
