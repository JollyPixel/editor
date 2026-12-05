// Import Third-party Dependencies
import type { SceneTemplateReferenceJSON } from "@jolly-pixel/asset.scene/client";
import type {
  MenuBranch,
  MenuEntry,
  MenuItem
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { AssetNaming } from "../../components/SceneComponents.ts";
import type {
  TemplateEntry,
  TemplateLibraries
} from "../../scene/TemplateLibraries.ts";
import { TEMPLATE_ICON } from "./HierarchyRows.ts";

// CONSTANTS
const kPrefix = "place-template:";

export type PlaceTemplateAction = `${typeof kPrefix}${string}`;

type MenuLibraries = Pick<TemplateLibraries, "local" | "libraries">;

export function placeTemplateBranch(
  libraries: MenuLibraries,
  naming: AssetNaming,
  disabled: boolean
): MenuBranch<PlaceTemplateAction> {
  const local = libraries.local().map((entry) => templateItem(entry, disabled));
  const shared = libraries.libraries()
    .filter(({ templates }) => templates.length > 0)
    .map(({ scene, templates }): MenuBranch<PlaceTemplateAction> => {
      return {
        id: `library:${scene.id}`,
        label: naming.name(scene),
        icon: TEMPLATE_ICON,
        items: templates.map((entry) => templateItem(entry, disabled))
      };
    });
  const items: MenuEntry<PlaceTemplateAction>[] = [
    ...local,
    ...local.length > 0 && shared.length > 0 ? ["separator" as const] : [],
    ...shared
  ];

  return {
    id: "group:place-template",
    label: "Template instance",
    icon: TEMPLATE_ICON,
    disabled: items.length === 0,
    items
  };
}

export function isPlaceTemplateAction(
  action: string
): action is PlaceTemplateAction {
  return action.startsWith(kPrefix);
}

export function placedTemplate(
  libraries: Pick<TemplateLibraries, "findByKey">,
  action: PlaceTemplateAction
): SceneTemplateReferenceJSON | null {
  return libraries.findByKey(action.slice(kPrefix.length))?.reference ?? null;
}

function templateItem(
  { key, name }: TemplateEntry,
  disabled: boolean
): MenuItem<PlaceTemplateAction> {
  return {
    id: `${kPrefix}${key}`,
    label: name,
    icon: TEMPLATE_ICON,
    disabled
  };
}
