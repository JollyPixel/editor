// Import Third-party Dependencies
import type { SceneTemplateReferenceJSON } from "@jolly-pixel/asset.scene/client";
import type { MenuItem } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { AssetNaming } from "../../components/SceneComponents.ts";
import type { TemplateActions } from "../../editing/TemplateActions.ts";
import { TEMPLATE_ICON } from "../hierarchy/HierarchyRows.ts";

export type TemplateMenuAction =
  | "open-template"
  | "select-instances"
  | "share-template"
  | "unshare-template";

type MenuTemplates = Pick<TemplateActions, "canOpen" | "open" | "selectInstances" | "changeExported">;

export const SELECT_INSTANCES_ITEM: MenuItem<TemplateMenuAction> = {
  id: "select-instances",
  label: "Select instances",
  icon: TEMPLATE_ICON
};

export function openTemplateItem(
  templates: Pick<MenuTemplates, "canOpen">,
  naming: AssetNaming,
  reference: SceneTemplateReferenceJSON
): MenuItem<TemplateMenuAction> {
  const { scene } = reference;

  return {
    id: "open-template",
    label: scene === undefined ? "Edit template" : `Open ${naming.name(scene)}`,
    icon: scene === undefined ? "action-rename" : "view-frame",
    disabled: !templates.canOpen(reference)
  };
}

export function shareTemplateItem(
  exported: boolean,
  disabled: boolean
): MenuItem<TemplateMenuAction> {
  return {
    id: exported ? "unshare-template" : "share-template",
    label: exported ? "Stop sharing with other scenes" : "Share with other scenes",
    icon: TEMPLATE_ICON,
    disabled
  };
}

export function runTemplateMenuAction(
  templates: MenuTemplates,
  action: TemplateMenuAction,
  reference: SceneTemplateReferenceJSON
): void {
  switch (action) {
    case "open-template":
      templates.open(reference);
      break;
    case "select-instances":
      templates.selectInstances(reference);
      break;
    case "share-template":
    case "unshare-template":
      templates.changeExported(reference.id, action === "share-template");
      break;
    default:
      action satisfies never;
  }
}
