// Import Third-party Dependencies
import type { IconName } from "@jolly-pixel/ui";
import type { AuditRow } from "@jolly-pixel/server";

// Import Internal Dependencies
import type { AssetOpenDetail } from "../../assets/assetOpen.ts";

export interface AuditOpenAction {
  action: string;
  label: string;
  icon: IconName;
  target: AssetOpenDetail;
}

export function auditOpenActions(
  row: AuditRow
): AuditOpenAction[] {
  switch (row.type) {
    case "edits":
      return row.versions === null ?
        [openAsset(row.asset.id)] :
        [
          {
            action: "open-before",
            label: "Open before",
            icon: "undo",
            target: {
              assetId: row.asset.id,
              tag: row.versions.from
            }
          },
          {
            action: "open-after",
            label: "Open after",
            icon: "redo",
            target: {
              assetId: row.asset.id,
              tag: row.versions.to
            }
          }
        ];
    case "asset":
      return row.action === "deleted" ? [] : [openAsset(row.asset.id)];
    case "tag":
      return row.action === "created" ?
        [
          {
            action: "open-tag",
            label: "Open this tag",
            icon: "history",
            target: {
              assetId: row.asset.id,
              tag: row.name
            }
          }
        ] :
        [openAsset(row.asset.id)];
    default:
      return [];
  }
}

function openAsset(
  assetId: string
): AuditOpenAction {
  return {
    action: "open",
    label: "Open asset",
    icon: "file",
    target: {
      assetId
    }
  };
}
